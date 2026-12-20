"""
Fonti di conferma dalle aziende di trasporto:

- Roma Servizi per la Mobilità (rete ATAC e linee private di Roma): API WordPress pubblica,
  https://romamobilita.it/wp-json/wp/v2/infomobilita?search=sciopero
  (il sito di ATAC è protetto da un sistema anti-bot, quindi non lo leggiamo direttamente)
- GTT Torino: canale Telegram pubblico degli avvisi, anteprima web https://t.me/s/gttavvisi
  (il sito GTT non pubblica gli scioperi tra gli avvisi)
- Trenitalia: pagina Notizie Infomobilità, generata dal server
- ANM Napoli: elenco notizie, sito Salesforce generato via JavaScript (serve Playwright)

Ogni avviso viene trasformato nel formato comune dello spider. La data dello sciopero si ricava
dal testo usando come riferimento la data di pubblicazione dell'avviso, perché gli avvisi
vengono pubblicati giorni prima e spesso riscritti il giorno stesso ("Oggi sciopero...").
"""
from __future__ import annotations

import html as html_lib
import re
from datetime import datetime, timedelta

import requests
from bs4 import BeautifulSoup

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/131.0 Safari/537.36 ScioperiFacili/1.0"
    ),
    "Accept-Language": "it-IT,it;q=0.9",
}

ROMA_SOURCE = "Roma Servizi per la Mobilità (rete ATAC)"
ROMA_API = "https://romamobilita.it/wp-json/wp/v2/infomobilita"
GTT_SOURCE = "GTT Torino (canale avvisi)"
GTT_URL = "https://t.me/s/gttavvisi"
TRENITALIA_SOURCE = "Trenitalia Infomobilità"
TRENITALIA_URL = "https://www.trenitalia.com/it/informazioni/Infomobilita/notizie-infomobilita.html"
ANM_SOURCE = "ANM Napoli"
ANM_URL = "https://www.anm.it/s/notizia-home/Notizia_Home__c?language=it"
ATM_SOURCE = "ATM Milano"
ATM_URL = "https://www.atm.it/it/Pagine/default.aspx"
TRENORD_SOURCE = "Trenord"
TRENORD_URL = "https://www.trenord.it/news/trenord-informa/avvisi/"

MESI = {
    "gennaio": 1, "febbraio": 2, "marzo": 3, "aprile": 4, "maggio": 5, "giugno": 6,
    "luglio": 7, "agosto": 8, "settembre": 9, "ottobre": 10, "novembre": 11, "dicembre": 12,
}
_MESI_RE = "|".join(MESI)

# Avvisi che smentiscono il coinvolgimento: non devono mai valere come conferma
NEGATIVE = re.compile(
    r"non\s+(?:è|e'|sarà|sara')\s+coinvolt|non\s+aderisc|servizi?\s+regolar|regolarmente\s+in\s+servizio\s+tutt|"
    r"sciopero\s+(?:è\s+stato\s+)?revocat|revoca\s+dello\s+sciopero|differit",
    re.IGNORECASE,
)
STRIKE_WORD = re.compile(r"\bscioper", re.IGNORECASE)


def _clean(text: str | None) -> str:
    text = html_lib.unescape(text or "")
    text = re.sub(r"<[^>]+>", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def _near_date(day: int, month: int, reference: datetime) -> datetime | None:
    """Data 'GG mese' senza anno: la prima occorrenza da (riferimento - 3 giorni) in avanti."""
    for year in (reference.year - 1, reference.year, reference.year + 1):
        try:
            d = datetime(year, month, day)
        except ValueError:
            continue
        if d >= (reference - timedelta(days=3)).replace(hour=0, minute=0, second=0, microsecond=0):
            return d
    return None


def _hm(h: str, m: str | None) -> tuple[int, int]:
    hour, minute = int(h), int(m or 0)
    if hour >= 24:
        return 23, 59
    return hour, minute


_TIME = r"(\d{1,2})(?:[.:,](\d{2}))?"


def parse_strike_window(text: str, reference: datetime) -> tuple[datetime, datetime, bool] | None:
    """
    Ricava (inizio, fine, orario_definito) dal testo di un avviso.
    Riconosce, in ordine:
      - "dalle 21.18 di lunedì 7 alle 21 di martedì 8 settembre" / "dalle 21 del 19 alle 21 del 20 gennaio"
      - "7-8 settembre", "19 e 20 gennaio"
      - "venerdì 4 dicembre" / "4 dicembre 2026" (con fascia "dalle 8,30 alle 12,30" se presente)
      - "oggi" / "stasera" / "domani" rispetto alla data di pubblicazione
    Restituisce None se non trova una data.
    """
    t = _clean(text).lower().replace("’", "'")

    # 1. intervallo su due giorni con orari espliciti
    m = re.search(
        rf"dalle(?:\s+ore)?\s+{_TIME}\s+(?:di\s+\w+\s+|del(?:l')?\s*)(\d{{1,2}})(?:\s+({_MESI_RE}))?\s+"
        rf"alle(?:\s+ore)?\s+{_TIME}\s+(?:di\s+\w+\s+|del(?:l')?\s*)(\d{{1,2}})\s+({_MESI_RE})",
        t,
    )
    if m:
        h1, m1, d1, mese1, h2, m2, d2, mese2 = m.groups()
        start = _near_date(int(d1), MESI[mese1 or mese2], reference)
        end = _near_date(int(d2), MESI[mese2], start or reference)
        if start and end:
            start = start.replace(hour=_hm(h1, m1)[0], minute=_hm(h1, m1)[1])
            end = end.replace(hour=_hm(h2, m2)[0], minute=_hm(h2, m2)[1])
            if start <= end:
                return start, end, True

    # 2. due giorni "7-8 settembre" / "19 e 20 gennaio"
    m = re.search(rf"\b(\d{{1,2}})\s*(?:-|e|al)\s*(\d{{1,2}})\s+({_MESI_RE})\b", t)
    if m:
        d1, d2, mese = m.groups()
        start = _near_date(int(d1), MESI[mese], reference)
        end = _near_date(int(d2), MESI[mese], start or reference)
        if start and end and start <= end:
            return start, end.replace(hour=23, minute=59), False

    # 3. un giorno con nome del mese (il primo che compare nel testo)
    day = None
    m = re.search(rf"\b(\d{{1,2}})\s+({_MESI_RE})\b", t)
    if m:
        day = _near_date(int(m.group(1)), MESI[m.group(2)], reference)
    # 4. riferimenti relativi alla data di pubblicazione
    elif re.search(r"\b(oggi|stasera|stamattina|questa sera|questa mattina|in corso|odiern)", t):
        day = reference.replace(hour=0, minute=0, second=0, microsecond=0)
    elif re.search(r"\bdomani\b", t):
        day = (reference + timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
    if not day:
        return None

    # fascia oraria sullo stesso giorno: "dalle 8,30 alle 12,30", "dalle 20 alle 24"
    windows = re.findall(rf"dalle(?:\s+ore)?\s+{_TIME}\s+alle(?:\s+ore)?\s+{_TIME}", t)
    is_full_day = re.search(r"\b24\s*ore\b|intera giornata|tutta la giornata", t)
    if len(windows) == 1 and not is_full_day:
        h1, m1, h2, m2 = windows[0]
        s = day.replace(hour=_hm(h1, m1)[0], minute=_hm(h1, m1)[1])
        e = day.replace(hour=_hm(h2, m2)[0], minute=_hm(h2, m2)[1])
        if e < s:
            e += timedelta(days=1)
        return s, e, True
    return day, day.replace(hour=23, minute=59), False


def _item(*, source, url, city, sector, text, window, company, published=None, link=None):
    start, end, has_time = window
    return {
        "published_at": published,
        "link": link or url,
        "city": city,
        "sector": sector,
        "description": text[:600],
        "start_time": start,
        "end_time": end,
        "source_name": source,
        "source_url": url,
        "company": company,
        "has_time": has_time,
    }


def _is_strike_notice(title: str) -> bool:
    """Il titolo deve parlare di sciopero e non deve essere una smentita ("GTT non è coinvolta...").
    Il testo non conta: un avviso vero può dire "servizio regolare sulle linee ATAC" per un'altra rete."""
    return bool(STRIKE_WORD.search(title)) and not NEGATIVE.search(title)


# --------------------------------------------------------------------------
# Roma Servizi per la Mobilità (API WordPress)
# --------------------------------------------------------------------------

def _roma_sector(text: str) -> str:
    t = text.lower()
    if "taxi" in t:
        return "Taxi / NCC"
    if re.search(r"ferrovi|trenitalia|\bfs\b|italo", t) and not re.search(r"metro|bus|tram|atac", t):
        return "Ferroviario"
    if "sciopero generale" in t:
        return "Sciopero Generale"
    return "TPL"


def parse_romamobilita(posts: list[dict]) -> list[dict]:
    items = []
    for p in posts:
        title = _clean(p.get("title", {}).get("rendered"))
        body = _clean(p.get("content", {}).get("rendered") or p.get("excerpt", {}).get("rendered"))
        link = p.get("link", "")
        slug_words = link.rstrip("/").rsplit("/", 1)[-1].replace("-", " ")
        # Solo avvisi che parlano di uno sciopero nel titolo o nell'indirizzo (non cortei o sit-in)
        if not _is_strike_notice(f"{title} {slug_words}"):
            continue
        try:
            published = datetime.fromisoformat(p["date"])
        except (KeyError, ValueError):
            continue
        # L'indirizzo conserva la data originale anche quando il titolo viene riscritto in "Oggi...":
        # "...sciopero-a-roma-il-27-..." -> "27 giugno" (mese della pubblicazione o il successivo)
        slug_hint = ""
        if not re.search(rf"\b({_MESI_RE})\b", slug_words):
            m = re.search(r"\b(?:il|del|dal)\s+(\d{1,2})\b(?!\s*(?:ore|linee|collegamenti|%))", slug_words)
            if m:
                d = int(m.group(1))
                month = published.month if d >= published.day else published.month % 12 + 1
                slug_hint = f"{d} {list(MESI)[month - 1]}. "
        # Prima l'indirizzo e il titolo, poi il testo: sono i punti più affidabili per la data
        window = parse_strike_window(f"{slug_hint}{title}. {slug_words}. {body}", published)
        if not window:
            # aggiornamenti in tempo reale ("Sciopero, agitazione ripresa alle 20"): stesso giorno
            day = published.replace(hour=0, minute=0, second=0, microsecond=0)
            window = (day, day.replace(hour=23, minute=59), False)
        items.append(_item(
            source=ROMA_SOURCE, url=ROMA_API, city="Roma", sector=_roma_sector(f"{title} {body}"),
            text=f"{title}. {body}", window=window, company="ATAC E LINEE BUS DI ROMA",
            published=published.replace(tzinfo=None), link=link or None,
        ))
    return items


def fetch_romamobilita(session: requests.Session | None = None) -> list[dict]:
    http = session or requests.Session()
    resp = http.get(
        ROMA_API,
        params={"search": "sciopero", "per_page": 30, "_fields": "date,link,title,excerpt,content"},
        headers=HEADERS,
        timeout=30,
    )
    resp.raise_for_status()
    return parse_romamobilita(resp.json())


# --------------------------------------------------------------------------
# GTT Torino (anteprima web del canale Telegram pubblico)
# --------------------------------------------------------------------------

def parse_gtt_telegram(html: str) -> list[dict]:
    soup = BeautifulSoup(html, "html.parser")
    items = []
    for msg in soup.select(".tgme_widget_message"):
        text_el = msg.select_one(".tgme_widget_message_text")
        time_el = msg.select_one("time[datetime]")
        if not text_el or not time_el:
            continue
        text = _clean(text_el.get_text(" "))
        if not _is_strike_notice(text):
            continue
        try:
            # orario UTC del messaggio -> ora italiana (basta un'approssimazione di 1 ora per il giorno)
            published = datetime.fromisoformat(time_el["datetime"]).replace(tzinfo=None) + timedelta(hours=1)
        except ValueError:
            continue
        link_el = msg.select_one("a.tgme_widget_message_date[href]")
        window = parse_strike_window(text, published)
        if not window:
            # "Sciopero nazionale di 24 ore. Nella giornata è previsto..." pubblicato il giorno stesso
            window = (published.replace(hour=0, minute=0, second=0, microsecond=0),
                      published.replace(hour=23, minute=59, second=0, microsecond=0), False)
        items.append(_item(
            source=GTT_SOURCE, url=GTT_URL, city="Torino", sector="TPL", text=text, window=window, company="GTT",
            published=published, link=link_el["href"] if link_el else None,
        ))
    return items


def fetch_gtt(session: requests.Session | None = None) -> list[dict]:
    http = session or requests.Session()
    resp = http.get(GTT_URL, params={"q": "sciopero"}, headers=HEADERS, timeout=30)
    resp.raise_for_status()
    return parse_gtt_telegram(resp.text)


# --------------------------------------------------------------------------
# Trenitalia (pagina Notizie Infomobilità)
# --------------------------------------------------------------------------

REGION_LABELS = {
    "abruzzo": "Abruzzo", "basilicata": "Basilicata", "calabria": "Calabria", "campania": "Campania",
    "emilia-romagna": "Emilia-Romagna", "emiliaromagna": "Emilia-Romagna", "friuli-venezia-giulia": "Friuli-Venezia Giulia",
    "friuliveneziagiulia": "Friuli-Venezia Giulia", "lazio": "Lazio", "liguria": "Liguria", "lombardia": "Lombardia",
    "marche": "Marche", "molise": "Molise", "piemonte": "Piemonte", "puglia": "Puglia", "sardegna": "Sardegna",
    "sicilia": "Sicilia", "toscana": "Toscana", "trentino": "Trentino-Alto Adige", "altoadige": "Trentino-Alto Adige",
    "alto-adige": "Trentino-Alto Adige", "umbria": "Umbria", "valledaosta": "Valle d'Aosta", "veneto": "Veneto",
}


def parse_trenitalia(html: str, today: datetime | None = None) -> list[dict]:
    soup = BeautifulSoup(html, "html.parser")
    items = []
    for box in soup.select("div.infomobility"):
        title_el = box.select_one(".infomobility-title")
        if not title_el:
            continue
        title = _clean(title_el.get_text(" "))
        body_el = box.select_one(".description")
        body = _clean(body_el.get_text(" ")) if body_el else ""
        if not _is_strike_notice(title):
            continue
        date_el = box.select_one(".infomobility-date")
        try:
            published = datetime.strptime(_clean(date_el.get_text()), "%d/%m/%Y") if date_el else (today or datetime.now())
        except ValueError:
            published = today or datetime.now()
        window = parse_strike_window(f"{title}. {body}", published)
        if not window:
            continue
        region_key = (box.select_one("[data-region]") or {}).get("data-region", "") if box.select_one("[data-region]") else ""
        region = REGION_LABELS.get(region_key.lower().replace(" ", ""))
        items.append(_item(
            source=TRENITALIA_SOURCE, url=TRENITALIA_URL, city=region or "Nazionale", sector="Ferroviario",
            text=f"{title}. {body}", window=window, company="TRENITALIA", published=published,
        ))
    return items


def fetch_trenitalia(session: requests.Session | None = None) -> list[dict]:
    http = session or requests.Session()
    resp = http.get(TRENITALIA_URL, headers=HEADERS, timeout=30)
    resp.raise_for_status()
    return parse_trenitalia(resp.text)


# --------------------------------------------------------------------------
# ANM Napoli (Salesforce, richiede Playwright)
# --------------------------------------------------------------------------

def parse_anm_rows(rows: list[tuple[str, str, str]]) -> list[dict]:
    """rows: (titolo, data pubblicazione GG/MM/AAAA, id notizia)"""
    items = []
    for title, pub, news_id in rows:
        title = _clean(title)
        if not _is_strike_notice(title):
            continue
        try:
            published = datetime.strptime(_clean(pub), "%d/%m/%Y")
        except ValueError:
            continue
        window = parse_strike_window(title, published)
        if not window:
            continue
        items.append(_item(
            source=ANM_SOURCE, url=ANM_URL, city="Napoli", sector="TPL", text=title, window=window,
            company="ANM DI NAPOLI", published=published,
        ))
    return items


async def fetch_anm(page) -> list[dict]:
    """Legge la tabella delle notizie ANM. I selettori CSS di Playwright attraversano lo shadow DOM."""
    await page.goto(ANM_URL, timeout=40000)
    await page.wait_for_selector("tr div.slds-truncate[title]", timeout=30000)
    rows = []
    for row in await page.locator("tr:has(div.slds-truncate[title])").all():
        title = await row.locator("div.slds-truncate").first.get_attribute("title") or ""
        cells = (await row.inner_text()).split("\n")
        pub = next((c for c in cells if re.fullmatch(r"\s*\d{2}/\d{2}/\d{4}\s*", c)), "")
        news_id = await row.locator("a[data-id]").first.get_attribute("data-id") if await row.locator("a[data-id]").count() else ""
        rows.append((title, pub, news_id or ""))
    return parse_anm_rows(rows)


# --------------------------------------------------------------------------
# ATM Milano e Trenord (siti dinamici, richiedono Playwright)
# --------------------------------------------------------------------------

_ATM_PUB_SUFFIX = re.compile(r"\s*[-–]\s*(\d{2})/(\d{2})\s*$")


def parse_atm_notices(notices: list[str], today: datetime | None = None) -> list[dict]:
    """
    notices: titoli (o testi completi) degli avvisi ATM che parlano di sciopero.
    ATM chiude i titoli con la data di pubblicazione "- GG/MM": la usiamo come riferimento.
    """
    today = today or datetime.now()
    items = []
    for raw in notices:
        text = _clean(raw)
        reference = today
        m = _ATM_PUB_SUFFIX.search(text)
        if m:
            day, month = int(m.group(1)), int(m.group(2))
            year = today.year - 1 if month > today.month + 1 else today.year
            try:
                reference = datetime(year, month, day)
            except ValueError:
                pass
            text = _ATM_PUB_SUFFIX.sub("", text)
        if not _is_strike_notice(text):
            continue
        window = parse_strike_window(text, reference)
        if not window:
            continue
        items.append(_item(source=ATM_SOURCE, url=ATM_URL, city="Milano", sector="TPL",
                           text=f"ATM Milano: {text}", window=window, company="ATM MILANO",
                           published=reference if m else None))
    return items


def parse_trenord_lines(lines: list[str], today: datetime | None = None) -> list[dict]:
    today = today or datetime.now()
    items, seen = [], set()
    for raw in lines:
        text = _clean(raw)
        if text in seen or not _is_strike_notice(text):
            continue
        seen.add(text)
        window = parse_strike_window(text, today)
        if not window:
            continue
        items.append(_item(source=TRENORD_SOURCE, url=TRENORD_URL, city="Lombardia", sector="Ferroviario",
                           text=f"Trenord: {text}", window=window, company="TRENORD"))
    return items


async def fetch_atm(page) -> list[dict]:
    """Avvisi di sciopero nella home di ATM (titoli dei link)."""
    await page.goto(ATM_URL, timeout=35000)
    await page.wait_for_timeout(3000)
    notices = []
    for a in await page.locator("a").all():
        txt = re.sub(r"\s+", " ", await a.inner_text()).strip()
        if 18 <= len(txt) <= 280 and STRIKE_WORD.search(txt) and txt not in notices:
            notices.append(txt)
    return parse_atm_notices(notices)


async def fetch_trenord(page) -> list[dict]:
    await page.goto(TRENORD_URL, timeout=35000)
    await page.wait_for_timeout(3000)
    lines = [re.sub(r"\s+", " ", ln).strip() for ln in (await page.locator("body").inner_text()).split("\n")]
    lines = [ln for ln in lines if len(ln) > 25 and STRIKE_WORD.search(ln)]
    return parse_trenord_lines(lines)
