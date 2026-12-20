import re
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.orm import Session, joinedload

from database import get_db
from models.strike import Strike
from security import require_admin
from scraper.scheduler import run_spider_safely
from scraper.mit import SOURCE_NAME as MIT_SOURCE_NAME
from scraper.spider import (
    split_multi_date_paragraph,
    extract_dates_from_text,
    find_city,
    classify_sector,
    smart_truncate,
    clean_atm_pub_date,
)

router = APIRouter(prefix="", tags=["Scioperi"])

# Aziende/enti riconoscibili nel testo: servono ad agganciare una notizia allo sciopero MIT giusto
KNOWN_ENTITIES = [
    "enav", "techno sky", "atm", "atvo", "amt", "amtab", "amat", "atac", "anm", "eav", "gtt", "tper",
    "trenord", "trenitalia", "italo", "ntv", "rfi", "arst", "ferrovie sud est", "sbb cargo",
    "malpensa", "linate", "fiumicino", "marco polo",
]

NOISE_KEYWORDS = [
    "siulp", "divise", "previdenza dedicata", "cambiamenti al servizio",
    "deviazioni", "felice romano",
]


def extract_entity_key(text: str) -> str:
    t_low = (text or "").lower()
    for ent in KNOWN_ENTITIES:
        if re.search(rf'\b{re.escape(ent)}\b', t_low):
            return ent
    if "sciopero generale" in t_low:
        return "sciopero_generale"
    return ""


def is_valid_strike_record(desc: str) -> bool:
    """Scarta record non pertinenti (deviazioni tram, articoli politici)."""
    d_low = desc.lower()
    if "siulp" in d_low or "previdenza dedicata" in d_low:
        return False
    if any(nk in d_low for nk in NOISE_KEYWORDS) and "sciopero" not in d_low:
        return False
    return True


def _source_ref(s: Strike) -> Optional[dict]:
    return {"id": s.source.id, "nome": s.source.name} if s.source else None


def _base_item(s: Strike, **overrides) -> dict:
    item = {
        "id_sciopero": s.id,
        "citta": s.city or "Nazionale",
        "settore": s.sector or "Trasporti",
        "data_inizio_dt": s.start_time,
        "data_fine_dt": s.end_time,
        "orario_definito": bool(s.has_time),
        "descrizione": s.description or "",
        "regione": s.region,
        "provincia": s.province,
        "azienda": s.company,
        "categoria": s.category,
        "sindacati": s.unions,
        "modalita": s.modality,
        "rilevanza": s.relevance,
        "note": s.notes,
        "fonti": [_source_ref(s)] if s.source else [],
        "ufficiale": bool(s.source and s.source.name == MIT_SOURCE_NAME),
        "entity": extract_entity_key(f"{s.company or ''} {s.description or ''}"),
    }
    item.update(overrides)
    return item


def _news_items(s: Strike) -> list[dict]:
    """Record di fonti non ufficiali (ATM, Trenord, giornali): testo libero da interpretare."""
    desc = clean_atm_pub_date(s.description or "")
    desc = re.sub(r'^(?:Sky TG24|Leggo\.it|Leggo)\s*[•\-:]\s*', '', desc, flags=re.IGNORECASE).strip()
    if not is_valid_strike_record(desc):
        return []

    source_name = s.source.name if s.source else ""
    chunks = split_multi_date_paragraph(desc) if any(k in source_name.lower() for k in ["leggo", "sky"]) else [desc]

    items = []
    for chunk in chunks:
        if len(chunks) > 1:
            c_start, c_end = extract_dates_from_text(chunk, allow_fallback=False)
            if not c_start:
                continue
            items.append(_base_item(
                s, citta=find_city(chunk), settore=classify_sector("", chunk),
                data_inizio_dt=c_start, data_fine_dt=c_end, descrizione=chunk,
                entity=extract_entity_key(chunk),
            ))
        else:
            city = s.city or "Nazionale"
            detected = find_city(chunk)
            if city == "Nazionale" and detected != "Nazionale":
                city = detected
            items.append(_base_item(s, citta=city, descrizione=chunk))
    return items


BROAD_SECTORS = {"sciopero generale", "plurisettoriale"}


def _same_place(news: dict, official: dict) -> bool:
    """La notizia riguarda un luogo coperto dallo sciopero ufficiale (o lo sciopero è nazionale)."""
    n = news["citta"].lower()
    places = {p.lower() for p in (official["citta"], official.get("provincia"), official.get("regione")) if p}
    return "nazionale" in places or n in places or any(n in p or p in n for p in places if len(p) > 3)


def _covers_day(official: dict, day) -> bool:
    return official["data_inizio_dt"].date() <= day <= official["data_fine_dt"].date()


def _matches(news: dict, official: dict) -> bool:
    """Una notizia conferma uno sciopero se cade nello stesso giorno, nello stesso luogo e nello stesso settore."""
    if not _covers_day(official, news["data_inizio_dt"].date()):
        return False
    if news["entity"] and news["entity"] == official["entity"]:
        return _same_place(news, official)
    sectors = {news["settore"].lower(), official["settore"].lower()}
    sector_ok = len(sectors) == 1 or bool(sectors & BROAD_SECTORS)
    if not sector_ok:
        return False
    # una notizia "nazionale" generica conferma solo uno sciopero nazionale
    if news["citta"].lower() == "nazionale":
        return official["citta"].lower() == "nazionale"
    return _same_place(news, official)


def _add_sources(target: dict, refs: list[dict]) -> None:
    for ref in refs:
        if ref and ref not in target["fonti"]:
            target["fonti"].append(ref)


def build_strike_list(strikes: list[Strike]) -> list[dict]:
    """
    Regole:
    1. Ogni riga del MIT è uno sciopero distinto e non viene mai fusa con un'altra riga MIT
       (es. il 15/01 ENAV Roma, ENAV Padova e ENAV Linate restano tre card separate).
    2. Una notizia di un'altra fonte che corrisponde a uno sciopero MIT (stesso giorno e stessa
       azienda, oppure stessa città e settore) diventa una fonte di conferma di quello sciopero.
    3. Le notizie senza corrispondenza vengono fuse tra loro se coincidono e restano
       "da verificare" (ufficiale = False).
    """
    official = [_base_item(s) for s in strikes if s.source and s.source.name == MIT_SOURCE_NAME]
    news = [it for s in strikes if not (s.source and s.source.name == MIT_SOURCE_NAME) for it in _news_items(s)]

    unmatched: list[dict] = []
    for item in news:
        target = next((o for o in official if _matches(item, o)), None)
        if target:
            _add_sources(target, item["fonti"])
            continue
        dup = next((u for u in unmatched if _matches(item, u) or _matches(u, item)), None)
        if dup:
            _add_sources(dup, item["fonti"])
            if len(item["descrizione"]) > len(dup["descrizione"]):
                dup["descrizione"] = item["descrizione"]
        else:
            unmatched.append(item)

    return official + unmatched


def _status(start: datetime, end: datetime, now: datetime) -> str:
    if start <= now <= end:
        return "in_corso"
    if start > now:
        return "in_programma"
    return "concluso"


def serialize(item: dict, now: datetime) -> dict:
    start, end = item["data_inizio_dt"], item["data_fine_dt"]
    return {
        "id_sciopero": item["id_sciopero"],
        "citta": item["citta"],
        "settore": item["settore"],
        "data_inizio": start.isoformat(),
        "data_fine": end.isoformat(),
        "orario_definito": item["orario_definito"],
        "descrizione_sintetica": smart_truncate(item["descrizione"], 295),
        "regione": item["regione"],
        "provincia": item["provincia"],
        "azienda": item["azienda"],
        "categoria": item["categoria"],
        "sindacati": item["sindacati"],
        "modalita": item["modalita"],
        "rilevanza": item["rilevanza"],
        "note": item["note"],
        "ufficiale": item["ufficiale"],
        "fonte_nome": " • ".join(f["nome"] for f in item["fonti"]),
        "fonti": item["fonti"],  # [{id, nome}] per votare l'affidabilità di ciascuna fonte
        "scioperoLNK": f"/api/scioperi/{item['id_sciopero']}",
        "stato": _status(start, end, now),
    }


@router.get("", status_code=status.HTTP_200_OK)
def get_scioperi(
    citta: Optional[str] = Query(None, description="Filtra per città, provincia o regione (es. Milano, Lazio)"),
    settore: Optional[str] = Query(None, description="Filtra per settore (es. TPL)"),
    attivi_ora: Optional[bool] = Query(False, description="Solo gli scioperi in corso adesso"),
    solo_futuri: Optional[bool] = Query(False, description="Solo gli scioperi in programma"),
    solo_ufficiali: Optional[bool] = Query(False, description="Solo gli scioperi confermati dal MIT"),
    page: int = Query(0, ge=0),
    size: int = Query(200, ge=1, le=500),
    db: Session = Depends(get_db),
):
    strikes = db.query(Strike).options(joinedload(Strike.source)).all()
    now = datetime.now()

    results = []
    for item in build_strike_list(strikes):
        row = serialize(item, now)
        if row["stato"] == "concluso":
            continue
        if citta:
            place = " ".join(filter(None, [row["citta"], row["provincia"], row["regione"]])).lower()
            if citta.lower() not in place:
                continue
        if settore and settore.lower() not in row["settore"].lower():
            continue
        if attivi_ora and row["stato"] != "in_corso":
            continue
        if solo_futuri and row["stato"] != "in_programma":
            continue
        if solo_ufficiali and not row["ufficiale"]:
            continue
        results.append(row)

    results.sort(key=lambda x: (x["data_inizio"], not x["ufficiale"]))
    total = len(results)
    return {
        "page": page,
        "size": size,
        "citta": citta,
        "total_results": total,
        "aggiornato_alle": now.isoformat(),
        "results": results[page * size: (page + 1) * size],
    }


@router.post("/trigger-spider", status_code=status.HTTP_200_OK, dependencies=[Depends(require_admin)])
async def trigger_spider_manually():
    """Avvio manuale dello spider: richiede l'header X-Admin-Token uguale ad ADMIN_TOKEN del .env."""
    result = await run_spider_safely()
    if result == "busy":
        return {"status": "busy", "message": "Un ciclo di scraping è già in esecuzione. Richiesta ignorata."}
    if result == "failed":
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Lo spider si è interrotto con un errore: controlla /api/logs per i dettagli.",
        )
    return {"status": "success", "message": "Spider multi-fonte eseguito con successo!"}


@router.get("/{id}", status_code=status.HTTP_200_OK)
def get_sciopero_detail(id: int, db: Session = Depends(get_db)):
    """Dettaglio pubblico di uno sciopero, nello stesso formato dell'elenco."""
    strike = db.query(Strike).options(joinedload(Strike.source)).filter(Strike.id == id).first()
    if not strike:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sciopero non trovato")
    items = build_strike_list([strike])
    if not items:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sciopero non trovato")
    return serialize(items[0], datetime.now())
