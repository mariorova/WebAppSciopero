"""Funzioni condivise dalle varie fonti dello spider."""
import hashlib
import re

CITY_NAMES = [
    "Milano", "Roma", "Napoli", "Torino", "Bologna", "Firenze", "Pisa", "Bari", "Venezia", "Genova",
    "Palermo", "Catania", "Verona", "Padova", "Trieste", "Cagliari", "Reggio Emilia", "Rimini",
    "Lombardia", "Lazio", "Toscana", "Campania", "Piemonte", "Emilia-Romagna", "Puglia", "Sicilia",
    "Veneto", "Liguria", "Sardegna",
]

# Aeroporti e aziende che indicano una città senza nominarla
PLACE_HINTS = {
    "malpensa": "Milano", "linate": "Milano", "fiumicino": "Roma", "ciampino": "Roma",
    "capodichino": "Napoli", "marco polo": "Venezia", "atvo": "Venezia", "amtab": "Bari",
    "falcone-borsellino": "Palermo", "palrmo": "Palermo",
}


def strike_fingerprint(item: dict) -> str:
    """Hash stabile di uno sciopero: stesso contenuto => stessa impronta => stesso ID nel DB."""
    key = "|".join([
        item["source_name"],
        item["start_time"].isoformat(),
        item["end_time"].isoformat(),
        item["city"].lower(),
        item["sector"].lower(),
        re.sub(r"\s+", " ", item["description"]).strip().lower(),
    ])
    return hashlib.sha256(key.encode("utf-8")).hexdigest()


def smart_truncate(text: str, max_len: int = 290) -> str:
    """Taglia il testo senza spezzare le parole a metà."""
    text = (text or "").strip()
    if len(text) <= max_len:
        return text
    cut = text[:max_len].rsplit(" ", 1)[0].rstrip(".,;:-«\"")
    return f"{cut}..."


def find_city(text: str) -> str:
    """Prima città o regione nominata nel testo, oppure 'Nazionale'."""
    low = (text or "").lower()
    for hint, city in PLACE_HINTS.items():
        if hint in low:
            return city
    for name in CITY_NAMES:
        if re.search(rf"\b{re.escape(name)}\b", text or "", re.IGNORECASE):
            return name
    return "Nazionale"


REGIONS = [
    "Abruzzo", "Basilicata", "Calabria", "Campania", "Emilia-Romagna", "Friuli-Venezia Giulia", "Lazio",
    "Liguria", "Lombardia", "Marche", "Molise", "Piemonte", "Puglia", "Sardegna", "Sicilia", "Toscana",
    "Trentino-Alto Adige", "Umbria", "Valle d'Aosta", "Veneto",
]

CITY_REGION = {
    "milano": "Lombardia", "roma": "Lazio", "napoli": "Campania", "torino": "Piemonte", "bologna": "Emilia-Romagna",
    "firenze": "Toscana", "pisa": "Toscana", "bari": "Puglia", "venezia": "Veneto", "verona": "Veneto",
    "padova": "Veneto", "genova": "Liguria", "palermo": "Sicilia", "catania": "Sicilia", "trieste": "Friuli-Venezia Giulia",
    "cagliari": "Sardegna", "reggio emilia": "Emilia-Romagna", "rimini": "Emilia-Romagna", "trento": "Trentino-Alto Adige",
    "bolzano": "Trentino-Alto Adige", "perugia": "Umbria", "ancona": "Marche", "pescara": "Abruzzo",
}


def region_of(place: str | None) -> str | None:
    """Regione di una città o di una regione scritta per esteso; None per 'Nazionale' o luoghi sconosciuti."""
    if not place:
        return None
    p = place.split("/")[0].strip()
    for r in REGIONS:
        if r.lower() == p.lower():
            return r
    return CITY_REGION.get(p.lower())
