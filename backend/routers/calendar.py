"""
Calendario degli scioperi da abbonare (formato iCalendar).

  GET /api/calendario.ics?luoghi=Lazio,Roma&mezzi=TPL,Ferroviario

Il telefono o Google Calendar controllano il feed da soli ogni poche ore: gli scioperi nuovi
compaiono e quelli revocati vengono segnati come annullati, senza bisogno di account.
"""
import os
from datetime import datetime, timedelta, timezone
from typing import Optional
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, Query
from fastapi.responses import Response
from sqlalchemy.orm import Session, joinedload

from database import get_db
from models.strike import Strike
from routers.strikes import build_strike_list, serialize
from scraper.common import region_of

router = APIRouter(tags=["Calendario"])

ROME = ZoneInfo("Europe/Rome")
FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173").rstrip("/")

# Mezzi per passeggeri: se l'utente non sceglie, il calendario esclude merci e autostrade
PASSENGER_SECTORS = {"TPL", "Ferroviario", "Aereo", "Marittimo", "Sciopero Generale", "Plurisettoriale", "Taxi / NCC"}
BROAD_SECTORS = {"Sciopero Generale", "Plurisettoriale"}


def _split(value: Optional[str]) -> list[str]:
    return [v.strip() for v in (value or "").split(",") if v.strip()]


def is_relevant(row: dict, places: list[str], modes: list[str]) -> bool:
    """Stessa regola del filtro "Per me" del sito."""
    wanted = set(modes) or PASSENGER_SECTORS
    if row["settore"] not in wanted and not (modes and row["settore"] in BROAD_SECTORS):
        return False
    if not places:
        return True
    if row["citta"] == "Nazionale" and not row["regione"]:
        return True
    wanted_regions = {region_of(p) or p for p in places}
    strike_places = {row["citta"].lower(), (row["provincia"] or "").lower()}
    return row["regione"] in wanted_regions or any(p.lower() in strike_places for p in places)


# Etichette dei settori nelle due lingue (come sul sito)
SECTOR_LABELS = {
    "TPL": ("bus, tram e metro", "bus, tram and metro"),
    "Ferroviario": ("treni", "trains"),
    "Aereo": ("aerei", "flights"),
    "Marittimo": ("traghetti", "ferries"),
    "Sciopero Generale": ("generale", "general strike"),
    "Plurisettoriale": ("più settori", "several sectors"),
    "Taxi / NCC": ("taxi e NCC", "taxis"),
    "Strade": ("strade", "roads"),
    "Merci": ("merci", "freight"),
}
TEXTS = {
    "it": {
        "strike": "Sciopero", "cancelled": "REVOCATO", "national": "Nazionale",
        "modality": "Modalità", "unions": "Sindacati", "notes": "Note", "sources": "Fonti",
        "unofficial": "Non ancora confermato dal Ministero.",
        "revoked": "Lo sciopero è stato revocato, sospeso o rinviato.",
        "details": "Dettagli", "name": "Scioperi", "all": " in Italia",
    },
    "en": {
        "strike": "Strike", "cancelled": "CANCELLED", "national": "Nationwide",
        "modality": "Details from the ministry (Italian)", "unions": "Unions", "notes": "Notes", "sources": "Sources",
        "unofficial": "Not yet confirmed by the Ministry of Transport.",
        "revoked": "The strike has been called off, suspended or postponed.",
        "details": "More information", "name": "Strikes", "all": " in Italy",
    },
}


def _esc(text: str) -> str:
    return (text or "").replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\n", "\\n")


def _fold(line: str) -> str:
    """Le righe iCalendar non devono superare 75 caratteri: si continuano con uno spazio."""
    out, raw = [], line.encode("utf-8")
    while len(raw) > 74:
        cut = 74
        while (raw[cut] & 0xC0) == 0x80:  # non spezzare un carattere UTF-8
            cut -= 1
        out.append(raw[:cut].decode("utf-8"))
        raw = raw[cut:]
    out.append(raw.decode("utf-8"))
    return "\r\n ".join(out)


def _utc(dt: datetime) -> str:
    return dt.replace(tzinfo=ROME).astimezone(timezone.utc).strftime("%Y%m%dT%H%M%SZ")


def build_ics(rows: list[dict], name: str, lang: str = "it") -> str:
    tx = TEXTS[lang]
    lang_param = "?lang=en" if lang == "en" else ""
    now = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    lines = [
        "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//ScioperiFacili//Calendario scioperi//IT",
        "CALSCALE:GREGORIAN", "METHOD:PUBLISH", f"X-WR-CALNAME:{_esc(name)}",
        "X-WR-TIMEZONE:Europe/Rome", "REFRESH-INTERVAL;VALUE=DURATION:PT6H", "X-PUBLISHED-TTL:PT6H",
    ]
    for r in rows:
        start = datetime.fromisoformat(r["data_inizio"])
        end = datetime.fromisoformat(r["data_fine"])
        who = r["azienda"] or r["descrizione_sintetica"][:80]
        url = f"{FRONTEND_URL}/sciopero/{r['id_sciopero']}{lang_param}"
        details = [
            r["modalita"] and f"{tx['modality']}: {r['modalita']}",
            r["sindacati"] and f"{tx['unions']}: {r['sindacati']}",
            r["note"] and f"{tx['notes']}: {r['note']}",
            f"{tx['sources']}: {r['fonte_nome']}",
            "" if r["ufficiale"] else tx["unofficial"],
            tx["revoked"] if r.get("revocato") else "",
            f"{tx['details']}: {url}",
        ]
        lines += ["BEGIN:VEVENT", f"UID:sciopero-{r['id_sciopero']}@scioperifacili", f"DTSTAMP:{now}"]
        if r["orario_definito"]:
            lines += [f"DTSTART:{_utc(start)}", f"DTEND:{_utc(end)}"]
        else:
            # giornata intera: la data di fine è esclusiva
            lines += [f"DTSTART;VALUE=DATE:{start:%Y%m%d}",
                      f"DTEND;VALUE=DATE:{(end + timedelta(days=1)):%Y%m%d}"]
        sector = SECTOR_LABELS.get(r["settore"], (r["settore"], r["settore"]))[0 if lang == "it" else 1]
        place = tx["national"] if r["citta"] == "Nazionale" else r["citta"]
        summary = tx["strike"] + " " + sector + " – " + place + ": " + who
        if r.get("revocato"):
            summary = tx["cancelled"] + " – " + summary
            lines.append("STATUS:CANCELLED")
        lines += [
            f"SUMMARY:{_esc(summary)}",
            f"DESCRIPTION:{_esc(chr(10).join(d for d in details if d))}",
            f"URL:{url}",
            "TRANSP:TRANSPARENT",
            "END:VEVENT",
        ]
    lines.append("END:VCALENDAR")
    return "\r\n".join(_fold(l) for l in lines) + "\r\n"


@router.get("/calendario.ics")
def strikes_calendar(
    luoghi: Optional[str] = Query(None, description="Regioni o città separate da virgola, es. Lazio,Roma"),
    mezzi: Optional[str] = Query(None, description="Settori separati da virgola, es. TPL,Ferroviario"),
    lang: str = Query("it", pattern="^(it|en)$", description="Lingua dei titoli e delle descrizioni"),
    db: Session = Depends(get_db),
):
    places, modes = _split(luoghi), _split(mezzi)
    now = datetime.now()
    strikes = db.query(Strike).options(joinedload(Strike.source)).all()
    rows = [serialize(item, now) for item in build_strike_list(strikes)]
    rows = [r for r in rows if r["stato"] != "concluso" and is_relevant(r, places, modes)]
    rows.sort(key=lambda r: r["data_inizio"])
    tx = TEXTS[lang]
    name = tx["name"] + (f" – {', '.join(places)}" if places else tx["all"])
    return Response(
        content=build_ics(rows, name, lang),
        media_type="text/calendar; charset=utf-8",
        headers={"Content-Disposition": 'inline; filename="scioperi.ics"', "Cache-Control": "public, max-age=900"},
    )
