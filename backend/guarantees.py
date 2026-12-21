"""
Fasce di garanzia: gli orari in cui, anche durante uno sciopero, il servizio deve funzionare.

Sono le fasce ABITUALI comunicate dalle aziende e dagli enti (verificate a dicembre 2026 sugli
avvisi ufficiali e sulla stampa che li riporta). Ogni sciopero può avere eccezioni: alcuni
scioperi (per esempio per il rinnovo del contratto nazionale) sono proclamati senza fasce,
e nei giorni festivi le aziende di trasporto locale possono non prevederle. Per questo il sito
le mostra come "fasce abituali" con il link all'avviso dell'azienda.

Fonti:
- ATM Milano: inizio servizio–8:45 e 15:00–18:00
- ATAC Roma: inizio servizio diurno–8:29 e 17:00–19:59
- GTT Torino: urbano e metro 6:00–9:00 e 12:00–15:00; extraurbano e SFM inizio–8:00 e 14:30–17:30
- ANM Napoli: bus, tram e filobus 5:30–8:30 e 17:00–20:00; metro e funicolari con orari per sciopero
- Trenitalia, Trenord, Trenitalia Tper (regionale): feriali 6:00–9:00 e 18:00–21:00,
  festivi (Trenitalia) 7:00–10:00 e 18:00–21:00; lunga percorrenza: elenco treni garantiti
- Trasporto aereo (ENAC): voli in partenza 7:00–10:00 e 18:00–21:00
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from datetime import date, datetime, time, timedelta

Window = tuple[str | None, str]  # (inizio "HH:MM" o None = inizio servizio, fine "HH:MM")


@dataclass(frozen=True)
class Rule:
    key: str
    ente: str
    mezzi: str
    feriali: tuple[Window, ...] = ()
    festivi: tuple[Window, ...] | None = None   # None = non comunicate: si mostra solo la nota
    nota: str | None = None
    fonte: str | None = None
    fonte_nome: str | None = None   # testo del link, es. "Treni garantiti Trenitalia"
    zona: str | None = None         # città o regione servita, per mettere prima quelle dell'utente
    extra: tuple[tuple[str, tuple[Window, ...]], ...] = field(default=())  # altre fasce per altri mezzi


ATM = Rule(
    "atm", "ATM Milano", "Metro, bus e tram",
    feriali=((None, "08:45"), ("15:00", "18:00")),
    fonte="https://www.atm.it/it/Pagine/default.aspx", fonte_nome="Avvisi ATM", zona="Milano",
)
ATAC = Rule(
    "atac", "ATAC Roma", "Metro, bus, tram e ferrovie urbane",
    feriali=((None, "08:29"), ("17:00", "19:59")),
    nota="Le linee bus affidate ad altre aziende possono funzionare regolarmente.",
    fonte="https://romamobilita.it/it/infomobilita", fonte_nome="Infomobilità di Roma", zona="Roma",
)
GTT = Rule(
    "gtt", "GTT Torino", "Metro, bus e tram urbani",
    feriali=(("06:00", "09:00"), ("12:00", "15:00")),
    extra=(("Extraurbano e linee SFM", ((None, "08:00"), ("14:30", "17:30"))),),
    nota="Le corse partite entro la fine della fascia arrivano a destinazione.",
    fonte="https://t.me/s/gttavvisi", fonte_nome="Avvisi GTT", zona="Torino",
)
ANM = Rule(
    "anm", "ANM Napoli", "Bus, tram e filobus",
    feriali=(("05:30", "08:30"), ("17:00", "20:00")),
    nota="Metro Linea 1, Linea 6 e funicolari hanno orari di prima e ultima corsa diversi per ogni sciopero: "
         "li trovi nell'avviso ANM.",
    fonte="https://www.anm.it", fonte_nome="Avvisi ANM", zona="Napoli",
)
TRENITALIA = Rule(
    "trenitalia", "Trenitalia regionale", "Treni regionali",
    feriali=(("06:00", "09:00"), ("18:00", "21:00")),
    festivi=(("07:00", "10:00"), ("18:00", "21:00")),
    nota="Circolano i treni nell'elenco dei garantiti della tua regione, non tutti quelli in fascia. "
         "Per Frecce e Intercity c'è un elenco nazionale di treni garantiti.",
    fonte="https://www.trenitalia.com/it/informazioni/treni-garantiti-incasodisciopero.html",
    fonte_nome="Treni garantiti Trenitalia",
)
TRENORD = Rule(
    "trenord", "Trenord", "Treni regionali in Lombardia",
    feriali=(("06:00", "09:00"), ("18:00", "21:00")),
    nota="L'elenco dei treni garantiti è sul sito Trenord.",
    fonte="https://www.trenord.it/news/trenord-informa/avvisi/", fonte_nome="Avvisi Trenord", zona="Lombardia",
)
ITALO = Rule(
    "italo", "Italo", "Alta velocità",
    nota="Italo pubblica l'elenco dei propri treni garantiti per ogni sciopero.",
    fonte="https://www.italotreno.com", fonte_nome="Sito di Italo",
)
ENAC = Rule(
    "enac", "Trasporto aereo (ENAC)", "Voli",
    feriali=(("07:00", "10:00"), ("18:00", "21:00")),
    festivi=(("07:00", "10:00"), ("18:00", "21:00")),
    nota="Partono i voli in orario in queste fasce, più quelli nell'elenco dei voli garantiti ENAC.",
    fonte="https://www.enac.gov.it/passeggeri/voli-garantiti-in-caso-di-sciopero",
    fonte_nome="Voli garantiti ENAC",
)

# Testi in inglese per ogni ente (il sito li usa con ?lang=en)
EN = {
    "atm": {"ente": "ATM Milan", "mezzi": "Metro, buses and trams", "fonte_nome": "ATM notices"},
    "atac": {"ente": "ATAC Rome", "mezzi": "Metro, buses, trams and urban railways",
             "nota": "Bus routes run by other companies may operate normally.", "fonte_nome": "Rome travel updates"},
    "gtt": {"ente": "GTT Turin", "mezzi": "Metro, city buses and trams",
            "nota": "Journeys that start before the end of the window reach their destination.",
            "fonte_nome": "GTT notices", "extra": {"Extraurbano e linee SFM": "Suburban buses and SFM lines"}},
    "anm": {"ente": "ANM Naples", "mezzi": "Buses, trams and trolleybuses",
            "nota": "Metro Line 1, Line 6 and the funiculars have different first and last runs for each strike: "
                    "you will find them in the ANM notice.", "fonte_nome": "ANM notices"},
    "trenitalia": {"ente": "Trenitalia regional", "mezzi": "Regional trains",
                   "nota": "Only the trains in your region's guaranteed list run, not every train in the window. "
                           "Frecce and Intercity have a national list of guaranteed trains.",
                   "fonte_nome": "Trenitalia guaranteed trains"},
    "trenord": {"ente": "Trenord", "mezzi": "Regional trains in Lombardy",
                "nota": "The list of guaranteed trains is on the Trenord website.", "fonte_nome": "Trenord notices"},
    "italo": {"ente": "Italo", "mezzi": "High-speed trains",
              "nota": "Italo publishes its own list of guaranteed trains for every strike.", "fonte_nome": "Italo website"},
    "enac": {"ente": "Air travel (ENAC)", "mezzi": "Flights",
             "nota": "Flights scheduled to depart in these windows operate, plus those on ENAC's list of guaranteed flights.",
             "fonte_nome": "ENAC guaranteed flights"},
}
HOLIDAY_NOTE = {
    "it": "Nei giorni festivi le fasce possono essere diverse o non previste: controlla l'avviso dell'azienda.",
    "en": "On Sundays and public holidays the windows may differ or not apply: check the operator's notice.",
}
START_OF_SERVICE = {"it": "Inizio servizio", "en": "Start of service"}

CITY_RULES = {"milano": ATM, "roma": ATAC, "torino": GTT, "napoli": ANM}
CITY_REGION = {"milano": "Lombardia", "roma": "Lazio", "torino": "Piemonte", "napoli": "Campania"}
ENTITY_RULES = {"atm": ATM, "atac": ATAC, "gtt": GTT, "anm": ANM}

NO_GUARANTEE = re.compile(r"senza\s+(?:le\s+)?fasce", re.IGNORECASE)


# --------------------------------------------------------------------------
# Giorni festivi
# --------------------------------------------------------------------------

def _easter(year: int) -> date:
    """Domenica di Pasqua (algoritmo di Meeus/Jones/Butcher)."""
    a, b, c = year % 19, year // 100, year % 100
    d, e = b // 4, b % 4
    f = (b + 8) // 25
    g = (b - f + 1) // 3
    h = (19 * a + b - d - g + 15) % 30
    i, k = c // 4, c % 4
    l_ = (32 + 2 * e + 2 * i - h - k) % 7
    m = (a + 11 * h + 22 * l_) // 451
    month = (h + l_ - 7 * m + 114) // 31
    day = (h + l_ - 7 * m + 114) % 31 + 1
    return date(year, month, day)


def is_holiday(day: date) -> bool:
    """Domeniche e festività nazionali italiane (il sabato è un giorno feriale)."""
    if day.weekday() == 6:
        return True
    fixed = {(1, 1), (1, 6), (4, 25), (5, 1), (6, 2), (8, 15), (11, 1), (12, 8), (12, 25), (12, 26)}
    if (day.month, day.day) in fixed:
        return True
    return day == _easter(day.year) + timedelta(days=1)  # Lunedì dell'Angelo


# --------------------------------------------------------------------------
# Quali fasce valgono per uno sciopero
# --------------------------------------------------------------------------

def _text(item: dict) -> str:
    return " ".join(str(item.get(k) or "") for k in ("azienda", "categoria", "modalita", "note", "descrizione")).lower()


def _is_national(item: dict) -> bool:
    return item["citta"].lower() == "nazionale" or (item.get("rilevanza") or "").lower() == "nazionale"


def _tpl_rules(item: dict) -> list[Rule]:
    """Aziende di trasporto locale coinvolte: per uno sciopero nazionale tutte, altrimenti quella del luogo."""
    entity = item.get("entity") or ""
    if entity in ENTITY_RULES:
        return [ENTITY_RULES[entity]]
    if _is_national(item):
        return [ATM, ATAC, GTT, ANM]
    places = {(item.get(k) or "").lower() for k in ("citta", "provincia")}
    region = item.get("regione")
    rules = []
    for city, rule in CITY_RULES.items():
        local = city in places
        regional = item["citta"] == region and CITY_REGION[city] == region
        # uno sciopero locale di un'altra azienda (es. Autoguidovie a Milano) non riguarda ATM:
        # se il MIT indica un'azienda e non è quella della città, non mostriamo nulla
        if (local or regional) and not item.get("azienda"):
            rules.append(rule)
    return rules


# Personale che non guida i treni (manutenzione della rete, pulizie in appalto): le fasce dei
# treni non servono, perché la circolazione di solito non si ferma.
NOT_TRAIN_STAFF = re.compile(r"manutenzion|appalt|pulizi", re.IGNORECASE)


def _listed_tpl_companies(item: dict) -> list[Rule] | None:
    """Il MIT a volte limita la parte TPL a un elenco di aziende ("*PER TPL SOCC. FER. SUD EST, GTT, ...").
    Restituisce le aziende che conosciamo in quell'elenco, oppure None se l'elenco non c'è."""
    note = (item.get("note") or "").lower()
    if not re.search(r"\bper\s+tpl\b", note):
        return None
    return [rule for key, rule in ENTITY_RULES.items() if re.search(rf"\b{key}\b", note)]


def _rail_rules(item: dict) -> list[Rule]:
    if NOT_TRAIN_STAFF.search(" ".join(str(item.get(k) or "") for k in ("categoria", "azienda"))):
        return []
    entity = item.get("entity") or ""
    if entity == "trenord":
        return [TRENORD]
    if entity in ("italo", "ntv"):
        return [ITALO]
    rules = [TRENITALIA]
    if _is_national(item) or item.get("regione") == "Lombardia" or item["citta"] == "Lombardia":
        rules.append(TRENORD)
    if _is_national(item):
        rules.append(ITALO)
    return rules


def rules_for(item: dict) -> list[Rule]:
    sector = item["settore"]
    text = _text(item)
    if sector == "Aereo":
        return [ENAC]
    if sector == "Ferroviario":
        return _rail_rules(item)
    if sector == "TPL":
        return _tpl_rules(item)
    if sector in ("Sciopero Generale", "Plurisettoriale"):
        national = _is_national(item)
        rules: list[Rule] = []
        listed = _listed_tpl_companies(item)
        if listed is not None:
            rules += listed
        elif national or "tpl" in text or "trasporto pubblico" in text or sector == "Sciopero Generale":
            rules += _tpl_rules({**item, "entity": "", "azienda": None})
        if national or "ferrovi" in text:
            rules += _rail_rules({**item, "entity": ""})
        if "aere" in text or "aeroport" in text:
            rules.append(ENAC)
        return rules
    return []


def _t(value: str) -> time:
    h, m = value.split(":")
    return time(int(h), int(m))


def _short(value: str) -> str:
    return value[1:] if value.startswith("0") else value  # "06:00" -> "6:00"


def _label(w: Window, lang: str = "it") -> str:
    start = START_OF_SERVICE[lang] if w[0] is None else _short(w[0])
    return f"{start} – {_short(w[1])}"


def _overlaps(windows: tuple[Window, ...], start: datetime, end: datetime) -> bool:
    """Almeno una fascia cade dentro l'orario dello sciopero (in uno qualsiasi dei giorni coinvolti)."""
    day = start.date()
    while day <= end.date():
        for w in windows:
            ws = datetime.combine(day, _t(w[0] or "05:00"))
            we = datetime.combine(day, _t(w[1]))
            if ws < end and we > start:
                return True
        day += timedelta(days=1)
    return False


def main_day(start: datetime, end: datetime) -> date:
    """Il giorno su cui cade la maggior parte dello sciopero (es. dalle 21 del 21 alle 21 del 22 -> il 22)."""
    return (start + (end - start) / 2).date()


def guarantees_for(item: dict, lang: str = "it") -> dict | None:
    """
    Fasce garantite per uno sciopero, nel formato mostrato dalla scheda:
    {"giorno": "feriale"|"festivo", "senza_fasce": bool, "enti": [{ente, mezzi, fasce, altre, nota, fonte}]}
    Restituisce None se non abbiamo dati per le aziende coinvolte. lang: "it" oppure "en".
    """
    lang = lang if lang in ("it", "en") else "it"
    if item.get("revocato"):
        return None
    rules = rules_for(item)
    if not rules:
        return None
    start, end = item["data_inizio_dt"], item["data_fine_dt"]
    festivo = is_holiday(main_day(start, end))
    timed = bool(item.get("orario_definito"))

    enti = []
    for rule in rules:
        en = EN.get(rule.key, {}) if lang == "en" else {}
        windows = rule.festivi if festivo else rule.feriali
        nota = en.get("nota", rule.nota) if rule.nota else None
        if festivo and rule.festivi is None and rule.feriali:
            windows = ()
            nota = HOLIDAY_NOTE[lang]
        # uno sciopero di poche ore che non tocca nessuna fascia: le fasce non servono
        if timed and windows and not _overlaps(windows, start, end):
            continue
        extra_names = en.get("extra", {})
        enti.append({
            "chiave": rule.key,
            "ente": en.get("ente", rule.ente),
            "mezzi": en.get("mezzi", rule.mezzi),
            "fasce": [_label(w, lang) for w in windows or ()],
            "altre": [{"mezzi": extra_names.get(m, m), "fasce": [_label(w, lang) for w in ws]} for m, ws in rule.extra]
                     if not festivo else [],
            "nota": nota,
            "fonte": rule.fonte,
            "fonte_nome": en.get("fonte_nome", rule.fonte_nome or rule.ente),
            "zona": rule.zona,
        })
    if not enti:
        return None
    return {
        "giorno": "festivo" if festivo else "feriale",
        "senza_fasce": bool(NO_GUARANTEE.search(_text(item))),
        "enti": enti,
    }
