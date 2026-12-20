"""
Spider per il portale scioperi del Ministero delle Infrastrutture e dei Trasporti.

Il portale (https://scioperi.mit.gov.it/scioperi) è la fonte ufficiale: ogni sciopero
nei trasporti va proclamato con preavviso e finisce lì. Le pagine sono generate dal
server e ogni riga della tabella porta i dati negli attributi data-* (inizio, fine,
sindacato, settore, categoria, modalità, rilevanza, regione, provincia, stato, note),
quindi basta una normale richiesta HTTP: niente Playwright.

Se la pagina HTML non risponde o cambia formato, si usa il feed RSS
(https://scioperi.mit.gov.it/feed) come riserva.
"""
from __future__ import annotations

import re
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta

import requests
from bs4 import BeautifulSoup

MIT_BASE = "https://scioperi.mit.gov.it"
MIT_LIST_URL = f"{MIT_BASE}/scioperi"
MIT_FEED_URL = f"{MIT_BASE}/feed"
SOURCE_NAME = "Ministero delle Infrastrutture e dei Trasporti (MIT)"

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/131.0 Safari/537.36 ScioperiFacili/1.0"
    ),
    "Accept-Language": "it-IT,it;q=0.9",
}

# Settori del MIT -> settori usati dall'app
SECTOR_MAP = {
    "trasporto pubblico locale": "TPL",
    "ferroviario": "Ferroviario",
    "appalti ferroviari": "Ferroviario",
    "aereo": "Aereo",
    "elicotteri": "Aereo",
    "marittimo": "Marittimo",
    "generale": "Sciopero Generale",
    "plurisettoriale": "Plurisettoriale",
    "taxi": "Taxi / NCC",
    "ncc": "Taxi / NCC",
    "trasporto merci": "Merci",
    "circolazione e sicurezza stradale": "Strade",
}


def _clean(value: str | None) -> str:
    return re.sub(r"\s+", " ", value or "").strip()


def map_sector(mit_sector: str) -> str:
    return SECTOR_MAP.get(_clean(mit_sector).lower(), _clean(mit_sector) or "Trasporti")


def _parse_date(value: str) -> datetime | None:
    try:
        return datetime.strptime(_clean(value), "%d/%m/%Y")
    except ValueError:
        return None


def _time(h: str, m: str) -> tuple[int, int]:
    hour, minute = int(h), int(m)
    if hour >= 24:  # "ALLE 24.00" = fine giornata
        return 23, 59
    return hour, minute


def _date_near(day: int, month: int, reference: datetime) -> datetime:
    """Data 'GG/M' senza anno: prende l'anno più vicino alla data di riferimento."""
    candidates = []
    for year in (reference.year - 1, reference.year, reference.year + 1):
        try:
            candidates.append(datetime(year, month, day))
        except ValueError:
            pass
    return min(candidates, key=lambda d: abs((d - reference).days))


_RANGE_WITH_DAYS = re.compile(
    r"DALLE\s+(\d{1,2})[.:](\d{2})\s+DEL\s+(\d{1,2})/(\d{1,2})\s+ALLE\s+(\d{1,2})[.:](\d{2})\s+DEL\s+(\d{1,2})/(\d{1,2})",
    re.IGNORECASE,
)
_RANGE_SAME_DAY = re.compile(r"DALLE\s+(\d{1,2})[.:](\d{2})\s+ALLE\s+(\d{1,2})[.:](\d{2})", re.IGNORECASE)


def parse_time_window(modalita: str, start_day: datetime, end_day: datetime) -> tuple[datetime, datetime, bool]:
    """
    Ricava inizio e fine precisi dalla colonna 'modalità' del MIT.
    Restituisce (inizio, fine, orario_definito). Se la modalità descrive più fasce
    (turni, settori diversi) o non contiene orari, usa le giornate intere.
    """
    text = _clean(modalita).upper()
    full_start = start_day.replace(hour=0, minute=0)
    full_end = end_day.replace(hour=23, minute=59)

    # Più clausole ("FERROVIARIO ...; *TPL: INTERA PRESTAZIONE DEL 20/1"): settori con orari diversi.
    # Teniamo l'inizio esplicito se c'è, ma la fine va a fine giornata per coprire tutte le clausole.
    multi_clause = ";" in text

    # "DALLE 21.00 DEL 19/1 ALLE 20.59 DEL 20/1": l'unico caso con giorni espliciti
    with_days = _RANGE_WITH_DAYS.findall(text)
    if len(with_days) == 1 and text.count("DALLE") == 1:
        h1, m1, d1, mo1, h2, m2, d2, mo2 = with_days[0]
        s = _date_near(int(d1), int(mo1), start_day).replace(hour=_time(h1, m1)[0], minute=_time(h1, m1)[1])
        e = _date_near(int(d2), int(mo2), end_day).replace(hour=_time(h2, m2)[0], minute=_time(h2, m2)[1])
        if s <= e:
            if multi_clause:
                return s, max(e, full_end), False
            return s, e, True

    # "DALLE 9.30 ALLE 17.30" su un solo giorno
    same_day = _RANGE_SAME_DAY.findall(text)
    if len(same_day) == 1 and text.count("DALLE") == 1 and start_day.date() == end_day.date() and not multi_clause:
        h1, m1, h2, m2 = same_day[0]
        s = start_day.replace(hour=_time(h1, m1)[0], minute=_time(h1, m1)[1])
        e = start_day.replace(hour=_time(h2, m2)[0], minute=_time(h2, m2)[1])
        if e < s:  # fascia che scavalca la mezzanotte
            e += timedelta(days=1)
        return s, e, not (s.hour == 0 and s.minute == 0 and e.hour == 23 and e.minute == 59)

    return full_start, full_end, False


def extract_company(categoria: str) -> str:
    """'PERSONALE SOC. AMT DI GENOVA' -> 'AMT DI GENOVA'. Se non c'è 'SOC.', restituisce la categoria."""
    cat = _clean(categoria)
    m = re.search(r"\bSOCC?\.\s*(.+)$", cat, re.IGNORECASE)
    return m.group(1).strip() if m else cat


def location_label(regione: str, provincia: str) -> str:
    reg = _clean(regione)
    prov = _clean(provincia)
    if prov and prov.lower() not in ("tutte", "tutti", "-"):
        return prov
    if reg and reg.lower() != "italia":
        return reg
    return "Nazionale"


def build_item(row: dict) -> dict | None:
    """Trasforma una riga del MIT (dizionario dei campi data-*) nel formato dello spider."""
    stato = _clean(row.get("stato"))
    revoked = "revoc" in stato.lower()

    start_day = _parse_date(row.get("inizio", ""))
    end_day = _parse_date(row.get("fine", "")) or start_day
    if not start_day:
        return None

    modalita = _clean(row.get("modalita"))
    start, end, has_time = parse_time_window(modalita, start_day, end_day)
    regione = _clean(row.get("regione"))
    provincia = _clean(row.get("provincia"))
    categoria = _clean(row.get("categoria"))
    sindacato = _clean(row.get("sindacato"))
    settore_mit = _clean(row.get("settore"))
    note = _clean(row.get("note"))
    azienda = extract_company(categoria)

    city = location_label(regione, provincia)
    if city == "Nazionale":
        # es. "ENAV APT NAPOLI", "AEROPORTO ... DI PALERMO": la sede è scritta nell'azienda
        from scraper.common import find_city
        hint = find_city(categoria)
        if hint != "Nazionale":
            city = hint

    description = " • ".join(p for p in [categoria, modalita, f"Sindacati: {sindacato}" if sindacato else ""] if p)

    return {
        "city": city,
        "sector": map_sector(settore_mit),
        "description": description,
        "start_time": start,
        "end_time": end,
        "source_name": SOURCE_NAME,
        "source_url": MIT_LIST_URL,
        # campi strutturati
        "region": None if regione.lower() in ("", "italia") else regione,
        "province": None if provincia.lower() in ("", "tutte") else provincia,
        "company": azienda,
        "category": categoria,
        "unions": sindacato,
        "modality": modalita,
        "relevance": _clean(row.get("rilevanza")),
        "notes": note or None,
        "mit_sector": settore_mit,
        "has_time": has_time,
        "proclaimed_on": _parse_date(row.get("proclamazione", "")),
        "status": "revocato" if revoked else "programmato",
    }


def parse_list_html(html: str) -> list[dict]:
    """Estrae i dizionari data-* da ogni riga della tabella del MIT."""
    soup = BeautifulSoup(html, "html.parser")
    rows = []
    for tr in soup.select("tr[data-inizio]"):
        rows.append({k[5:]: v for k, v in tr.attrs.items() if k.startswith("data-") and not k.startswith("data-bs-")})
    return rows


def parse_feed_xml(xml_text: str) -> list[dict]:
    """Riserva: il feed RSS ha gli stessi campi, scritti come 'Etichetta: valore' su più righe."""
    labels = {
        "data inizio": "inizio", "data fine": "fine", "modalità": "modalita", "settore": "settore",
        "rilevanza": "rilevanza", "regione": "regione", "provincia": "provincia",
        "sindacati": "sindacato", "categoria": "categoria", "data proclamazione": "proclamazione",
        "note": "note",
    }
    root = ET.fromstring(xml_text)
    rows = []
    for item in root.iter("item"):
        text = f"{item.findtext('title') or ''}\n{item.findtext('description') or ''}"
        row = {"stato": "In Programma"}
        for chunk in re.split(r"\n| - (?=[A-Z][a-zà ]+:)", text):
            if ":" not in chunk:
                continue
            label, value = chunk.split(":", 1)
            key = labels.get(_clean(label).lower())
            if key and key not in row:
                row[key] = _clean(value)
        if row.get("inizio"):
            rows.append(row)
    return rows


def _dedupe(items: list[dict]) -> list[dict]:
    """Il MIT a volte pubblica due righe identiche (stessa proclamazione ricevuta due volte).
    Se una delle due è revocata e l'altra no, vince quella ancora in programma."""
    seen, out = set(), []
    for it in sorted(items, key=lambda i: i.get("status") == "revocato"):
        key = (it["start_time"], it["end_time"], it["category"], it["modality"], it["unions"])
        if key not in seen:
            seen.add(key)
            out.append(it)
    return out


REVOKED_STATE = 3  # filtro "Revocato" del portale (include revoche, sospensioni e differimenti)


def fetch_revoked_rows(http: requests.Session, max_pages: int = 3) -> list[dict]:
    """Righe revocate con data di fine non ancora passata (le più vecchie non servono)."""
    cutoff = datetime.now() - timedelta(days=1)
    rows: list[dict] = []
    for page in range(1, max_pages + 1):
        resp = http.get(
            MIT_LIST_URL,
            params={"stato": REVOKED_STATE, "per_page": 100, "sort": "dataInizio", "direction": "desc", "page": page},
            headers=HEADERS,
            timeout=30,
        )
        resp.raise_for_status()
        page_rows = parse_list_html(resp.text)
        recent = [r for r in page_rows if (_parse_date(r.get("fine", "")) or cutoff) >= cutoff]
        rows.extend(r for r in recent if "revoc" in _clean(r.get("stato")).lower())
        if len(page_rows) < 100 or len(recent) < len(page_rows):
            break
    return rows


def fetch_mit_strikes(session: requests.Session | None = None, max_pages: int = 10) -> list[dict]:
    """
    Scarica tutti gli scioperi in programma dal MIT.
    Prova la tabella HTML (100 righe per pagina) e, se fallisce, il feed RSS.
    Solleva un'eccezione solo se falliscono entrambi.
    """
    http = session or requests.Session()
    rows: list[dict] = []
    html_error = None
    try:
        for page in range(1, max_pages + 1):
            resp = http.get(
                MIT_LIST_URL,
                params={"per_page": 100, "sort": "dataInizio", "direction": "asc", "page": page},
                headers=HEADERS,
                timeout=30,
            )
            resp.raise_for_status()
            page_rows = parse_list_html(resp.text)
            rows.extend(page_rows)
            if len(page_rows) < 100:
                break
        if not rows:
            raise ValueError("nessuna riga trovata nella tabella del MIT (formato cambiato?)")
    except Exception as e:  # noqa: BLE001 - qualsiasi errore fa scattare la riserva
        html_error = e
        print(f"[MIT] Tabella HTML non disponibile ({e}), uso il feed RSS")
        resp = http.get(MIT_FEED_URL, headers=HEADERS, timeout=30)
        resp.raise_for_status()
        rows = parse_feed_xml(resp.text)
        if not rows:
            raise RuntimeError(f"MIT non raggiungibile: HTML ({html_error}) e RSS vuoto") from e

    # Scioperi revocati, sospesi o differiti: restano sul tabellone con l'etichetta REVOCATO
    # finché la data non è passata, così chi li aveva visti sa che non ci saranno.
    # Un errore qui non deve fermare il giro: è un'informazione in più.
    try:
        rows.extend(fetch_revoked_rows(http))
    except Exception as e:  # noqa: BLE001
        print(f"[MIT] Elenco dei revocati non disponibile ({e})")

    items = [it for it in (build_item(r) for r in rows) if it]
    items = _dedupe(items)
    print(f"[MIT] {len(rows)} righe lette, {len(items)} scioperi validi")
    return items
