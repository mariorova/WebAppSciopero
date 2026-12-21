"""
Il mio tragitto: il percorso abituale dell'utente confrontato con gli scioperi in programma.

Come funziona
1. Transitous (https://transitous.org) calcola il percorso con i mezzi pubblici su un giorno
   feriale vicino, all'ora in cui l'utente parte di solito. Non si calcola sul giorno dello
   sciopero perché alcune aziende (per esempio ATM e ANM) pubblicano gli orari solo per pochi
   giorni: il percorso abituale è comunque quello che serve sapere.
2. Per ogni tratta si riconosce l'azienda (Atac, ATM, GTT, ANM, Trenitalia, Trenord...).
3. Ogni sciopero dei prossimi 60 giorni viene confrontato con le tratte: stesso mezzo, stessa
   azienda o stessa zona. "coinvolto" se l'azienda coincide, "possibile" se lo sciopero riguarda
   tutto il settore (per esempio uno sciopero nazionale dei treni) e l'azienda non è indicata.
4. Per ogni sciopero si cerca un'alternativa senza il mezzo coinvolto (per esempio solo bus e
   metro se scioperano i treni) e si riportano le fasce garantite delle aziende interessate.
"""
from __future__ import annotations

import re
import time
from datetime import datetime, timedelta
from threading import Lock
from typing import Optional
from zoneinfo import ZoneInfo

import requests
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session, joinedload

from database import get_db
from guarantees import NOT_TRAIN_STAFF, _listed_tpl_companies, guarantees_for
from models.strike import Strike
from routers.strikes import build_strike_list

router = APIRouter(tags=["Il mio tragitto"])

TRANSITOUS = "https://api.transitous.org/api"
HEADERS = {"User-Agent": "ScioperiFacili/1.0 (il mio tragitto)"}
ROME = ZoneInfo("Europe/Rome")
HORIZON_DAYS = 60
CACHE_TTL = 6 * 3600
ITALY = (35.4, 47.2, 6.5, 18.6)  # lat min, lat max, lon min, lon max

# Mezzi di Transitous -> famiglia usata per confrontare con gli scioperi
RAIL = {"RAIL", "HIGHSPEED_RAIL", "LONG_DISTANCE", "NIGHT_RAIL", "REGIONAL_RAIL", "REGIONAL_FAST_RAIL", "SUBURBAN"}
URBAN = {"BUS", "COACH", "TRAM", "SUBWAY", "METRO", "FUNICULAR", "AERIAL_LIFT", "CABLE_CAR", "TROLLEYBUS"}
FERRY = {"FERRY"}
FAMILY_OF = {**{m: "treno" for m in RAIL}, **{m: "urbano" for m in URBAN}, **{m: "nave" for m in FERRY}}

# Come chiamiamo il mezzo nella scheda (il frontend lo traduce)
KIND_OF = {
    **{m: "treno" for m in RAIL}, "SUBWAY": "metro", "METRO": "metro", "TRAM": "tram", "BUS": "bus",
    "TROLLEYBUS": "bus", "COACH": "bus", "FERRY": "nave", "FUNICULAR": "funicolare", "AERIAL_LIFT": "funicolare",
    "CABLE_CAR": "funicolare",
}

# Per l'alternativa: quali mezzi chiedere a Transitous escludendo una famiglia
TRANSIT_MODES_WITHOUT = {
    "treno": "BUS,COACH,TRAM,SUBWAY,FERRY,FUNICULAR,AERIAL_LIFT",
    "urbano": "RAIL,FERRY",
    "nave": "RAIL,BUS,COACH,TRAM,SUBWAY,FUNICULAR,AERIAL_LIFT",
}

# Nome dell'azienda in Transitous -> sigla usata negli scioperi
AGENCY_PATTERNS = [
    (r"\batac\b", "atac"),
    (r"\batm\b", "atm"),
    (r"azienda napoletana mobilit|\banm\b", "anm"),
    (r"\bgtt\b", "gtt"),
    (r"trenitalia tper|\btper\b", "tper"),
    (r"trenitalia", "trenitalia"),
    (r"trenord", "trenord"),
    (r"\bitalo\b|\bntv\b", "italo"),
    (r"\bamt\b", "amt"),
    (r"\bamat\b", "amat"),
    (r"\bamtab\b", "amtab"),
    (r"\beav\b|ente autonomo volturno", "eav"),
    (r"\bactv\b", "actv"),
    (r"\batv\b", "atv"),
    (r"\bcotral\b", "cotral"),
    (r"ferrovie sud est", "ferrovie sud est"),
]

# Nome leggibile delle aziende, per le tratte stimate (senza orari)
AGENCY_LABELS = {
    "atac": "ATAC", "atm": "ATM", "anm": "ANM", "gtt": "GTT", "tper": "Trenitalia Tper", "trenitalia": "Trenitalia",
    "trenord": "Trenord", "italo": "Italo", "amt": "AMT", "amat": "AMAT", "amtab": "AMTAB", "eav": "EAV",
    "actv": "ACTV", "atv": "ATV", "cotral": "Cotral", "ferrovie sud est": "Ferrovie del Sud Est",
}
KIND_ORDER = ["treno", "metro", "tram", "bus", "funicolare", "nave"]
FAMILY_OF_KIND = {"treno": "treno", "metro": "urbano", "tram": "urbano", "bus": "urbano", "funicolare": "urbano", "nave": "nave"}
STOP_RADIUS = 0.004  # circa 400 metri

_cache: dict[tuple, tuple[float, object]] = {}
_lock = Lock()


def _cached(key: tuple, fn):
    now = time.time()
    with _lock:
        hit = _cache.get(key)
        if hit and now - hit[0] < CACHE_TTL:
            return hit[1]
    value = fn()
    with _lock:
        _cache[key] = (now, value)
        if len(_cache) > 2000:
            for k in sorted(_cache, key=lambda k: _cache[k][0])[:500]:
                _cache.pop(k, None)
    return value


def entity_of(agency: str) -> str:
    text = (agency or "").lower()
    for pattern, key in AGENCY_PATTERNS:
        if re.search(pattern, text):
            return key
    return ""


def _parse_point(value: str) -> tuple[float, float]:
    try:
        lat_s, lon_s = value.split(",")
        lat, lon = round(float(lat_s), 5), round(float(lon_s), 5)
    except (ValueError, AttributeError):
        raise HTTPException(status_code=422, detail="Coordinate non valide: usa il formato lat,lon")
    if not (ITALY[0] <= lat <= ITALY[1] and ITALY[2] <= lon <= ITALY[3]):
        raise HTTPException(status_code=422, detail="Il tragitto deve essere in Italia")
    return lat, lon


def reference_departure(hhmm: str, now: Optional[datetime] = None) -> datetime:
    """Il prossimo giorno feriale (da domani) all'ora indicata, ora italiana."""
    now = (now or datetime.now(ROME)).astimezone(ROME)
    try:
        h, m = (int(x) for x in hhmm.split(":"))
        if not (0 <= h < 24 and 0 <= m < 60):
            raise ValueError
    except (ValueError, AttributeError):
        raise HTTPException(status_code=422, detail="Ora non valida: usa il formato HH:MM")
    day = now.date() + timedelta(days=1)
    while day.weekday() >= 5:
        day += timedelta(days=1)
    return datetime(day.year, day.month, day.day, h, m, tzinfo=ROME)


# --------------------------------------------------------------------------- Transitous

def fetch_plan(origin: tuple, dest: tuple, when: datetime, transit_modes: Optional[str] = None) -> dict:
    params = {
        "fromPlace": f"{origin[0]},{origin[1]}",
        "toPlace": f"{dest[0]},{dest[1]}",
        "time": when.isoformat(),
    }
    if transit_modes:
        params["transitModes"] = transit_modes
    key = ("plan", params["fromPlace"], params["toPlace"], params["time"], transit_modes)

    def call():
        resp = requests.get(f"{TRANSITOUS}/v5/plan", params=params, headers=HEADERS, timeout=20)
        resp.raise_for_status()
        return resp.json()

    return _cached(key, call)


def fetch_area(lat: float, lon: float) -> dict:
    """Città e regione di un punto."""
    def call():
        try:
            resp = requests.get(f"{TRANSITOUS}/v1/reverse-geocode", params={"place": f"{lat},{lon}"},
                                headers=HEADERS, timeout=10)
            resp.raise_for_status()
            results = resp.json()
        except Exception:  # noqa: BLE001 - senza zona si confronta solo per azienda e scioperi nazionali
            return {"citta": None, "regione": None}
        areas = results[0].get("areas", []) if results else []
        return {
            "citta": next((a["name"] for a in areas if a.get("adminLevel") == 8), None),
            "regione": next((a["name"] for a in areas if a.get("adminLevel") == 4), None),
        }

    return _cached(("area", round(lat, 3), round(lon, 3)), call)


def fetch_stops_near(lat: float, lon: float) -> list[dict]:
    """Fermate entro circa 400 metri (con il codice, che contiene il nome dell'azienda)."""
    def call():
        resp = requests.get(
            f"{TRANSITOUS}/v1/map/stops",
            params={"min": f"{lat - STOP_RADIUS},{lon - STOP_RADIUS}", "max": f"{lat + STOP_RADIUS},{lon + STOP_RADIUS}"},
            headers=HEADERS, timeout=10,
        )
        resp.raise_for_status()
        return resp.json()

    try:
        return _cached(("stops", round(lat, 4), round(lon, 4)), call)
    except Exception:  # noqa: BLE001 - senza fermate non si stima nulla
        return []


def entity_of_stop(stop_id: str) -> str:
    """Il codice della fermata contiene il nome dell'archivio orari: "it-Lombardia-Trenord_S01512" -> trenord."""
    feed = (stop_id or "").split("_")[0].replace("-", " ")
    return entity_of(feed)


def modes_near(stops: list[dict]) -> list[dict]:
    """Mezzi e aziende che passano da un punto: [{mezzo, ente}] senza doppioni."""
    seen, out = set(), []
    for stop in stops:
        ente = entity_of_stop(stop.get("stopId", ""))
        for mode in stop.get("modes") or []:
            kind = KIND_OF.get(mode)
            if kind and (kind, ente) not in seen:
                seen.add((kind, ente))
                out.append({"mezzo": kind, "ente": ente})
    # a parità di mezzo, prima quelli con l'azienda riconosciuta
    out.sort(key=lambda m: (KIND_ORDER.index(m["mezzo"]), m["ente"] == ""))
    return out


def suggest_modes(start: list[dict], end: list[dict]) -> list[dict]:
    """
    Mezzi probabili quando non c'è un percorso: il treno se c'è una stazione a entrambi i capi
    (con l'azienda della stazione di partenza, di solito quella della linea), altrimenti i mezzi
    che passano da entrambi i capi, altrimenti quelli della partenza.
    """
    def first(lst, kind):
        return next((m for m in lst if m["mezzo"] == kind), None)

    rail_a, rail_b = first(start, "treno"), first(end, "treno")
    if rail_a and rail_b:
        return [rail_a if rail_a["ente"] else rail_b]
    common = [m for m in start if any(m["mezzo"] == n["mezzo"] for n in end)]
    picked = common or start or end
    out, kinds = [], set()
    for m in picked:
        if m["mezzo"] not in kinds:
            kinds.add(m["mezzo"])
            out.append(m)
    return out[:3]


def parse_modes(value: str) -> list[dict]:
    """"treno:trenord,bus:atm" -> [{mezzo, ente}] (mezzi scelti dall'utente)."""
    out = []
    for part in (value or "").split(","):
        kind, _, ente = part.strip().partition(":")
        if kind in FAMILY_OF_KIND and ente in ("", *AGENCY_LABELS):
            out.append({"mezzo": kind, "ente": ente})
    return out[:6]


def estimated_option(modes: list[dict], when: datetime) -> dict:
    """Percorso stimato, senza orari: una tratta per mezzo, nell'ora in cui l'utente parte (un'ora di viaggio)."""
    start = when.astimezone(ZoneInfo("UTC"))
    end = start + timedelta(hours=1)
    return {
        "stimato": True,
        "durata_min": None,
        "cambi": max(len(modes) - 1, 0),
        "a_piedi_min": None,
        "partenza": start.isoformat(),
        "arrivo": end.isoformat(),
        "tratti": [
            {
                "mezzo": m["mezzo"], "famiglia": FAMILY_OF_KIND[m["mezzo"]], "linea": "",
                "azienda": AGENCY_LABELS.get(m["ente"], ""), "ente": m["ente"], "verso": "", "da": "", "a": "",
                "partenza": start.isoformat(), "arrivo": end.isoformat(), "colore": None, "colore_testo": None,
            }
            for m in modes
        ],
    }


# --------------------------------------------------------------------------- percorsi

def simplify(itinerary: dict) -> Optional[dict]:
    """Percorso nel formato della scheda: solo le tratte con un mezzo, più i minuti a piedi."""
    legs, walk = [], 0
    for leg in itinerary.get("legs", []):
        mode = leg.get("mode", "")
        if mode == "WALK" or mode not in FAMILY_OF:
            walk += int(leg.get("duration") or 0)
            continue
        legs.append({
            "mezzo": KIND_OF.get(mode, "bus"),
            "famiglia": FAMILY_OF[mode],
            "linea": leg.get("routeShortName") or "",
            "azienda": leg.get("agencyName") or "",
            "ente": entity_of(leg.get("agencyName")),
            "verso": leg.get("headsign") or "",
            "da": leg["from"]["name"],
            "a": leg["to"]["name"],
            "partenza": leg.get("startTime"),
            "arrivo": leg.get("endTime"),
            "colore": leg.get("routeColor") or None,
            "colore_testo": leg.get("routeTextColor") or None,
        })
    if not legs:
        return None
    return {
        "durata_min": round((itinerary.get("duration") or 0) / 60),
        "cambi": max(len(legs) - 1, 0),
        "a_piedi_min": round(walk / 60),
        "partenza": itinerary.get("startTime"),
        "arrivo": itinerary.get("endTime"),
        "tratti": legs,
    }


def best_options(plan: dict, limit: int = 3) -> list[dict]:
    """Le soluzioni migliori: tempo totale, con 5 minuti di penalità per ogni cambio; senza doppioni."""
    options = [o for o in (simplify(i) for i in plan.get("itineraries", [])) if o]
    options.sort(key=lambda o: o["durata_min"] + 5 * o["cambi"])
    seen, out = set(), []
    for o in options:
        signature = tuple((t["mezzo"], t["linea"], t["ente"]) for t in o["tratti"])
        if signature not in seen:
            seen.add(signature)
            out.append(o)
    return out[:limit]


# --------------------------------------------------------------------------- scioperi

def _place_matches(item: dict, zone: dict) -> bool:
    """Lo sciopero vale nella zona del tragitto (città o regione di partenza o arrivo)."""
    if item["citta"] == "Nazionale" or (item.get("rilevanza") or "").lower() == "nazionale":
        return True
    places = {(item.get(k) or "").lower() for k in ("citta", "provincia", "regione")} - {""}
    return bool(places & {p.lower() for p in zone["citta"] | zone["regioni"]})


def leg_impact(item: dict, leg: dict, zone: dict) -> Optional[str]:
    """'coinvolto', 'possibile' oppure None: quanto uno sciopero riguarda una tratta."""
    sector = item["settore"]
    family = leg["famiglia"]
    strike_entity = item.get("entity") or ""
    same_company = bool(leg["ente"]) and leg["ente"] == strike_entity
    # anche con la stessa azienda conta il luogo: uno sciopero di Trenitalia in Sicilia non tocca Roma
    if not _place_matches(item, zone):
        return None

    if sector == "Ferroviario":
        if family != "treno" or NOT_TRAIN_STAFF.search(f"{item.get('categoria') or ''} {item.get('azienda') or ''}"):
            return None
        if same_company:
            return "coinvolto"
        if strike_entity and leg["ente"] and strike_entity in ("trenitalia", "trenord", "italo", "tper"):
            return None  # sciopero di un'altra impresa ferroviaria
        return "possibile" if _place_matches(item, zone) else None

    if sector == "TPL":
        if family != "urbano":
            return None
        if same_company:
            return "coinvolto"
        if strike_entity and strike_entity not in ("sciopero_generale",):
            return None  # sciopero di un'altra azienda
        if not _place_matches(item, zone):
            return None
        listed = _listed_tpl_companies(item)
        if listed is not None:
            return "coinvolto" if any(r.key == leg["ente"] for r in listed) else None
        return "possibile"

    if sector == "Marittimo":
        return ("coinvolto" if same_company else "possibile") if family == "nave" and _place_matches(item, zone) else None

    if sector in ("Sciopero Generale", "Plurisettoriale"):
        if not _place_matches(item, zone):
            return None
        if family == "urbano":
            listed = _listed_tpl_companies(item)
            if listed is not None:
                return "coinvolto" if any(r.key == leg["ente"] for r in listed) else None
        if family == "treno" and NOT_TRAIN_STAFF.search(item.get("categoria") or ""):
            return None
        return "possibile"

    return None


def _guarantees_for_legs(item: dict, legs: list[dict], lang: str) -> list[dict]:
    """Fasce garantite delle sole aziende delle tratte coinvolte."""
    data = guarantees_for(item, lang)
    if not data or data.get("senza_fasce"):
        return []
    keys = {leg["ente"] for leg in legs}
    if any(leg["famiglia"] == "treno" and not leg["ente"] for leg in legs):
        keys.add("trenitalia")
    return [e for e in data["enti"] if e.get("chiave") in keys]


def _strike_summary(item: dict) -> dict:
    return {
        "id_sciopero": item["id_sciopero"],
        "settore": item["settore"],
        "citta": item["citta"],
        "azienda": item.get("azienda"),
        "data_inizio": item["data_inizio_dt"].isoformat(),
        "data_fine": item["data_fine_dt"].isoformat(),
        "orario_definito": item.get("orario_definito"),
        "ufficiale": item.get("ufficiale", True),
    }


def _local_time(iso: str) -> datetime:
    return datetime.fromisoformat(iso.replace("Z", "+00:00")).astimezone(ROME)


def travels_during(item: dict, option: dict) -> bool:
    """
    Il viaggio abituale cade durante lo sciopero? Si confronta l'orario del viaggio (dalla prima
    partenza all'ultimo arrivo) con l'orario dello sciopero, in ognuno dei giorni che copre.
    Gli scioperi senza orario definito (tutta la giornata, più fasce) contano sempre.
    """
    if not item.get("orario_definito"):
        return True
    try:
        dep = _local_time(option["tratti"][0]["partenza"])
        arr = _local_time(option["tratti"][-1]["arrivo"])
    except (KeyError, TypeError, ValueError):
        return True
    start, end = item["data_inizio_dt"], item["data_fine_dt"]
    span = arr - dep
    day = start.date()
    while day <= end.date():
        trip_start = datetime.combine(day, dep.time())
        if trip_start < end and trip_start + span > start:
            return True
        day += timedelta(days=1)
    return False


def strikes_for_option(option: dict, items: list[dict], zone: dict, lang: str) -> list[dict]:
    found = []
    for item in items:
        if not travels_during(item, option):
            continue
        impacts = [(i, leg_impact(item, leg, zone)) for i, leg in enumerate(option["tratti"])]
        hit = [(i, level) for i, level in impacts if level]
        if not hit:
            continue
        legs = [option["tratti"][i] for i, _ in hit]
        found.append({
            "sciopero": _strike_summary(item),
            "tratti": [i for i, _ in hit],
            "livello": "coinvolto" if any(level == "coinvolto" for _, level in hit) else "possibile",
            "famiglie": sorted({leg["famiglia"] for leg in legs}),
            "fasce": _guarantees_for_legs(item, legs, lang),
            "senza_fasce": bool((guarantees_for(item, lang) or {}).get("senza_fasce")),
            "_item": item,
        })
    return found


def find_alternative(origin, dest, when, families: list[str], item: dict, zone: dict) -> Optional[dict]:
    """Percorso senza i mezzi coinvolti, che lo sciopero stesso non tocca. None se non c'è."""
    if len(families) != 1 or families[0] not in TRANSIT_MODES_WITHOUT:
        return None
    try:
        plan = fetch_plan(origin, dest, when, TRANSIT_MODES_WITHOUT[families[0]])
    except Exception:  # noqa: BLE001 - l'alternativa è un di più
        return None
    for option in best_options(plan, limit=4):
        if not any(leg_impact(item, leg, zone) for leg in option["tratti"]):
            return option
    return None


def upcoming_items(db: Session, now: datetime) -> list[dict]:
    strikes = db.query(Strike).options(joinedload(Strike.source)).all()
    limit = now + timedelta(days=HORIZON_DAYS)
    return [
        it for it in build_strike_list(strikes)
        if not it["revocato"] and it["data_fine_dt"] >= now and it["data_inizio_dt"] <= limit
    ]


# --------------------------------------------------------------------------- API

@router.get("/luoghi")
def search_places(q: str = Query(..., min_length=2, max_length=80), lang: str = Query("it", pattern="^(it|en)$")):
    """Fermate, stazioni e indirizzi in Italia che corrispondono al testo (per il campo Da/A)."""
    def call():
        resp = requests.get(f"{TRANSITOUS}/v1/geocode", params={"text": q, "language": lang},
                            headers=HEADERS, timeout=10)
        resp.raise_for_status()
        return resp.json()

    try:
        results = _cached(("geo", q.lower().strip(), lang), call)
    except Exception:  # noqa: BLE001
        raise HTTPException(status_code=502, detail="Ricerca dei luoghi non disponibile")
    return {"risultati": parse_places(results)}


def parse_places(results: list[dict], limit: int = 6) -> list[dict]:
    out, seen = [], set()
    for r in results:
        if r.get("country") not in (None, "IT"):
            continue
        lat, lon = r.get("lat"), r.get("lon")
        if lat is None or not (ITALY[0] <= lat <= ITALY[1] and ITALY[2] <= lon <= ITALY[3]):
            continue
        areas = r.get("areas", [])
        city = next((a["name"] for a in areas if a.get("adminLevel") == 8), None)
        region = next((a["name"] for a in areas if a.get("adminLevel") == 4), None)
        key = (r.get("name", "").lower(), city)
        if key in seen:
            continue
        seen.add(key)
        out.append({
            "nome": r.get("name", ""),
            "zona": ", ".join(x for x in (city, region) if x),
            "lat": round(lat, 5),
            "lon": round(lon, 5),
            "tipo": "fermata" if r.get("type") == "STOP" else "luogo",
            "mezzi": sorted({KIND_OF[m] for m in r.get("modes") or [] if m in KIND_OF}),
        })
        if len(out) >= limit:
            break
    return out


@router.get("")
def check_journey(
    da: str = Query(..., description="Partenza: lat,lon"),
    a: str = Query(..., description="Arrivo: lat,lon"),
    ora: str = Query("08:00", description="Ora abituale di partenza, HH:MM"),
    mezzi: Optional[str] = Query(None, max_length=200,
                                 description="Mezzi scelti dall'utente, es. treno:trenord,bus:atm (salta il calcolo del percorso)"),
    lang: str = Query("it", pattern="^(it|en)$"),
    db: Session = Depends(get_db),
):
    origin, dest = _parse_point(da), _parse_point(a)
    if origin == dest:
        raise HTTPException(status_code=422, detail="Partenza e arrivo coincidono")
    when = reference_departure(ora)
    chosen_modes = parse_modes(mezzi) if mezzi else []

    options: list[dict] = []
    if not chosen_modes:
        try:
            options = best_options(fetch_plan(origin, dest, when))
        except Exception:  # noqa: BLE001 - si prosegue con la stima dei mezzi
            options = []

    # Senza percorso (azienda che non pubblica gli orari, o mezzi scelti a mano): si stima quali
    # mezzi passano da partenza e arrivo e si controllano gli scioperi su quelli.
    estimate, available = None, []
    if not options:
        start_modes = modes_near(fetch_stops_near(*origin))
        end_modes = modes_near(fetch_stops_near(*dest))
        available: list[dict] = []
        for m in start_modes + end_modes:
            if m not in available:
                available.append(m)
        available.sort(key=lambda m: (KIND_ORDER.index(m["mezzo"]), m["ente"] == ""))
        for m in available:
            m["azienda"] = AGENCY_LABELS.get(m["ente"], "")
        picked = chosen_modes or suggest_modes(start_modes, end_modes)
        if picked:
            estimate = estimated_option(picked, when)

    areas = [fetch_area(*origin), fetch_area(*dest)]
    zone = {
        "citta": {x["citta"] for x in areas if x["citta"]},
        "regioni": {x["regione"] for x in areas if x["regione"]},
    }

    items = upcoming_items(db, datetime.now())
    alternatives: dict[tuple, Optional[dict]] = {}
    for option in options:
        found = strikes_for_option(option, items, zone, lang)
        for f in found:
            item = f.pop("_item")
            key = (item["id_sciopero"], tuple(f["famiglie"]))
            if key not in alternatives:
                alternatives[key] = find_alternative(origin, dest, when, f["famiglie"], item, zone)
            f["alternativa"] = alternatives[key]
        found.sort(key=lambda f: f["sciopero"]["data_inizio"])
        option["scioperi"] = found

    if estimate:
        found = strikes_for_option(estimate, items, zone, lang)
        for f in found:
            f.pop("_item")
            f["alternativa"] = None  # senza orari non si può calcolare un'alternativa
        found.sort(key=lambda f: f["sciopero"]["data_inizio"])
        estimate["scioperi"] = found

    return {
        "riferimento": when.isoformat(),
        "zona": {"citta": sorted(zone["citta"]), "regioni": sorted(zone["regioni"])},
        "orizzonte_giorni": HORIZON_DAYS,
        "opzioni": options,
        "stima": estimate,
        "mezzi_disponibili": available,
    }
