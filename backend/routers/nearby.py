"""
Fermate e stazioni vicine all'utente (entro 10 km), per ogni mezzo di trasporto.

Fonte: Transitous (https://transitous.org), servizio pubblico e gratuito che raccoglie gli
orari ufficiali GTFS delle aziende di trasporto (Trenitalia, ATAC, ATM, GTT, Cotral...).
Un'area di 10 km in una grande città contiene migliaia di fermate: il backend le scarica,
tiene solo le più vicine per ogni mezzo e restituisce pochi KB al browser.
I risultati restano in cache per zona (celle di circa 300 m) per 24 ore.
"""
from __future__ import annotations

import math
import re
import time
from threading import Lock

import requests
from fastapi import APIRouter, HTTPException, Query

router = APIRouter(tags=["Fermate vicine"])

TRANSITOUS = "https://api.transitous.org/api/v1"
HEADERS = {"User-Agent": "ScioperiFacili/1.0 (fermate vicine)"}
MAX_KM = 10.0
CACHE_TTL = 24 * 3600

# Mezzi raggruppati come li pensa un viaggiatore; per ognuno quante fermate mostrare
GROUPS = [
    ("treno", "Treni", {"HIGHSPEED_RAIL", "LONG_DISTANCE", "NIGHT_RAIL", "REGIONAL_RAIL",
                        "REGIONAL_FAST_RAIL", "SUBURBAN", "RAIL"}, 3),
    ("metro", "Metropolitana", {"SUBWAY", "METRO"}, 3),
    ("tram", "Tram", {"TRAM"}, 3),
    ("bus", "Bus", {"BUS", "COACH"}, 4),
    ("nave", "Traghetti", {"FERRY"}, 2),
    ("funicolare", "Funicolari e funivie", {"FUNICULAR", "AERIAL_LIFT", "CABLE_CAR"}, 2),
    ("aereo", "Aeroporti", {"AIRPLANE"}, 2),
]

RAIL_MODES = GROUPS[0][2]

_cache: dict[tuple, tuple[float, dict]] = {}
_lock = Lock()


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


_SMALL = {"di", "del", "dei", "della", "delle", "dello", "da", "dal", "e", "in", "a", "al", "alla", "per", "su"}
_ROMAN = re.compile(r"^(?=[IVXL])M{0,3}(C[MD]|D?C{0,3})(X[CL]|L?X{0,3})(I[XV]|V?I{0,3})$")


def _nice_name(name: str) -> str:
    """
    Pulisce i nomi delle fermate:
    'ROMA | Termini FS (Piazza Cinquecento) # f14638' -> 'Termini FS (Piazza Cinquecento)'
    'NAPOLEONE III' -> 'Napoleone III', 'TERMINI (MA-MB-FS)' -> 'Termini (MA-MB-FS)'
    """
    name = re.sub(r"\s+#\s*\w+$", "", " ".join((name or "").split()))   # codice interno finale
    if " | " in name:
        name = name.split(" | ", 1)[1]                                     # prefisso "CITTÀ | "
    if not name.isupper():
        return name.strip()

    first = True

    def fix(m: re.Match) -> str:
        nonlocal first
        w = m.group(0)
        out = w
        prev = m.string[m.start() - 1] if m.start() > 0 else ""
        if prev == "." and w in {"LE", "ZZA", "ZZALE", "SO", "GO"}:
            out = w.lower()                     # V.LE -> V.le, P.ZZA -> P.zza
        elif _ROMAN.match(w) or (len(w) <= 2 and w.lower() not in _SMALL):
            out = w.upper()                     # III, FS, MA, MB
        elif not first and w.lower() in _SMALL:
            out = w.lower()
        else:
            out = w.capitalize()
        first = False
        return out

    return re.sub(r"[A-ZÀ-Ý]+", fix, name).strip()


def build_groups(stops: list[dict], lat: float, lon: float) -> list[dict]:
    groups = []
    for key, label, modes, limit in GROUPS:
        best: dict[str, dict] = {}
        for s in stops:
            s_modes = set(s.get("modes") or [])
            if not (s_modes & modes):
                continue
            # le stazioni di treno e metro elencano anche i bus sostitutivi: non sono fermate bus
            if key == "bus" and s_modes & (RAIL_MODES | {"SUBWAY", "METRO"}):
                continue
            d = haversine_km(lat, lon, s["lat"], s["lon"])
            if d > MAX_KM:
                continue
            name = _nice_name(s.get("name") or "")
            if not name:
                continue
            # la stessa fermata compare una volta per direzione o per binario: teniamo la più vicina
            k = name.lower()
            if k not in best or d < best[k]["distance_km"]:
                best[k] = {"name": name, "lat": s["lat"], "lon": s["lon"], "distance_km": round(d, 2)}
        if best:
            groups.append({
                "mode": key,
                "label": label,
                "stops": sorted(best.values(), key=lambda x: x["distance_km"])[:limit],
            })
    return groups


def _place(lat: float, lon: float) -> dict:
    """Città e regione dell'utente, per mostrare gli scioperi che lo riguardano."""
    try:
        resp = requests.get(f"{TRANSITOUS}/reverse-geocode", params={"place": f"{lat},{lon}"},
                            headers=HEADERS, timeout=10)
        resp.raise_for_status()
        results = resp.json()
        areas = results[0].get("areas", []) if results else []
        region = next((a["name"] for a in areas if a.get("adminLevel") == 4), None)
        city = next((a["name"] for a in areas if a.get("adminLevel") == 8), None)
        return {"citta": city, "regione": region}
    except Exception:  # noqa: BLE001 - il luogo è un di più, non deve bloccare le fermate
        return {"citta": None, "regione": None}


@router.get("")
def nearby_stops(
    lat: float = Query(..., ge=35.0, le=48.5, description="Latitudine (Italia)"),
    lon: float = Query(..., ge=6.0, le=19.0, description="Longitudine (Italia)"),
):
    # Arrotondiamo a ~300 m: protegge la privacy e permette di riusare la cache
    rlat, rlon = round(lat, 3), round(lon, 3)
    key = (rlat, rlon)
    now = time.time()
    with _lock:
        hit = _cache.get(key)
        if hit and now - hit[0] < CACHE_TTL:
            return hit[1]

    d_lat = MAX_KM / 111.0
    d_lon = MAX_KM / (111.0 * math.cos(math.radians(rlat)))
    try:
        resp = requests.get(
            f"{TRANSITOUS}/map/stops",
            params={"min": f"{rlat - d_lat},{rlon - d_lon}", "max": f"{rlat + d_lat},{rlon + d_lon}"},
            headers=HEADERS,
            timeout=20,
        )
        resp.raise_for_status()
        stops = resp.json()
    except Exception as e:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=f"Il servizio delle fermate non risponde: {e}") from e

    result = {
        "lat": rlat,
        "lon": rlon,
        "raggio_km": MAX_KM,
        "luogo": _place(rlat, rlon),
        "gruppi": build_groups(stops, rlat, rlon),
        "fonte": "Transitous (dati GTFS ufficiali delle aziende di trasporto)",
    }
    with _lock:
        if len(_cache) > 5000:
            _cache.clear()
        _cache[key] = (now, result)
    return result
