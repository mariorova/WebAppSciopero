"""
Spider multi-fonte di ScioperiFacili.

Fonti, in ordine di importanza:
  1. MIT, Osservatorio sui conflitti sindacali: elenco ufficiale (richiesta HTTP)
  2. Aziende lette con richieste HTTP: Roma Mobilità (rete ATAC), GTT (canale avvisi), Trenitalia
  3. Aziende con siti dinamici, lette con Playwright: ATM Milano, Trenord, ANM Napoli

Ogni giro registra nel log quanti avvisi ha letto ogni fonte e segnala le anomalie
(una fonte che di solito restituisce avvisi e all'improvviso ne restituisce zero
quasi sempre ha cambiato formato e va controllata).
"""
from __future__ import annotations

import asyncio
from dataclasses import dataclass
from datetime import datetime
from typing import Callable

from sqlalchemy.orm import Session

from database import SessionLocal
from models.source import Source
from models.spider_log import SpiderLog
from models.strike import Strike
from scraper import companies
from scraper.common import strike_fingerprint
from scraper.mit import SOURCE_NAME as MIT_SOURCE_NAME, fetch_mit_strikes


@dataclass(frozen=True)
class SourceSpec:
    key: str
    name: str
    fetch: Callable
    browser: bool = False
    # True se la pagina contiene sempre qualche avviso (anche passato): zero avvisi letti = anomalia
    expect_items: bool = True


SOURCES = [
    SourceSpec("mit", MIT_SOURCE_NAME, fetch_mit_strikes),
    SourceSpec("roma", companies.ROMA_SOURCE, companies.fetch_romamobilita),
    SourceSpec("gtt", companies.GTT_SOURCE, companies.fetch_gtt),
    SourceSpec("trenitalia", companies.TRENITALIA_SOURCE, companies.fetch_trenitalia, expect_items=False),
    SourceSpec("atm", companies.ATM_SOURCE, companies.fetch_atm, browser=True, expect_items=False),
    SourceSpec("trenord", companies.TRENORD_SOURCE, companies.fetch_trenord, browser=True, expect_items=False),
    SourceSpec("anm", companies.ANM_SOURCE, companies.fetch_anm, browser=True),
]

# Fonti non più usate: i loro vecchi record vengono rimossi dal database
RETIRED_SOURCES = ["Sky TG24 Cronaca", "Leggo.it Cronaca"]

# Campi strutturati opzionali che una fonte può fornire
STRUCTURED_FIELDS = (
    "region", "province", "company", "category", "unions", "modality",
    "relevance", "notes", "mit_sector", "has_time", "proclaimed_on",
    "status", "published_at", "link",
)


def remove_retired_sources(db: Session) -> None:
    for name in RETIRED_SOURCES:
        src = db.query(Source).filter(Source.name == name).first()
        if src:
            db.query(Strike).filter(Strike.source_id == src.id).delete()
            db.delete(src)
    db.flush()


def save_results(db: Session, groups: list[list[dict]]) -> int:
    """
    Salva i risultati, una lista di scioperi per fonte. Restituisce quanti scioperi NUOVI sono stati inseriti.
    Gli scioperi invariati (stessa impronta) mantengono il loro ID; quelli spariti dalla fonte vengono rimossi.
    Una fonte che in questo giro non ha restituito nulla non viene toccata.
    """
    total_saved = 0
    for group in groups:
        if not group:
            continue
        s_name, s_url = group[0]["source_name"], group[0]["source_url"]

        src = db.query(Source).filter(Source.name == s_name).first()
        if not src:
            src = Source(name=s_name, url=s_url)
            db.add(src)
            db.flush()
        else:
            src.url = s_url

        existing = {}
        for st in db.query(Strike).filter(Strike.source_id == src.id).all():
            if st.fingerprint:
                existing[st.fingerprint] = st
            else:
                db.delete(st)  # record creati prima delle impronte: vengono sostituiti

        seen = set()
        for item in group:
            fp = strike_fingerprint(item)
            if fp in seen:
                continue
            seen.add(fp)
            extra = {k: item[k] for k in STRUCTURED_FIELDS if k in item}
            if fp in existing:
                for k, v in extra.items():
                    setattr(existing[fp], k, v)
            else:
                db.add(Strike(
                    city=item["city"], sector=item["sector"], description=item["description"],
                    start_time=item["start_time"], end_time=item["end_time"],
                    source_id=src.id, fingerprint=fp, **extra,
                ))
                total_saved += 1
        for fp, old in existing.items():
            if fp not in seen:
                db.delete(old)
        db.flush()
    return total_saved


def detect_warnings(stats: dict[str, dict]) -> list[str]:
    """Anomalie da controllare: errori, o zero avvisi letti dove ce ne sono sempre."""
    warnings = []
    for spec in SOURCES:
        st = stats.get(spec.key)
        if not st:
            continue
        if st.get("errore"):
            warnings.append(f"{spec.name}: errore ({st['errore'][:160]})")
        elif spec.expect_items and st.get("letti", 0) == 0:
            warnings.append(f"{spec.name}: nessun avviso letto, il sito potrebbe aver cambiato formato")
    return warnings


async def _collect(spec: SourceSpec, now_threshold: datetime, page=None) -> tuple[list[dict], dict]:
    try:
        found = await spec.fetch(page) if spec.browser else await asyncio.to_thread(spec.fetch)
        future = [it for it in found if it["end_time"] >= now_threshold]
        print(f"[{spec.key.upper()}] avvisi letti: {len(found)}, scioperi futuri: {len(future)}")
        return future, {"letti": len(found), "futuri": len(future)}
    except Exception as e:  # noqa: BLE001 - una fonte non deve fermare le altre
        print(f"[{spec.key.upper()}] errore: {e}")
        return [], {"letti": 0, "futuri": 0, "errore": str(e)}


async def _collect_browser_sources(now_threshold: datetime) -> dict[str, tuple[list[dict], dict]]:
    from playwright.async_api import async_playwright

    results = {}
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True, args=["--no-sandbox"])
        context = await browser.new_context(user_agent=companies.HEADERS["User-Agent"])
        page = await context.new_page()
        for spec in (s for s in SOURCES if s.browser):
            results[spec.key] = await _collect(spec, now_threshold, page)
        await browser.close()
    return results


async def run_spider() -> None:
    db: Session = SessionLocal()
    log_entry = SpiderLog(status="RUNNING", records_added=0)
    db.add(log_entry)
    db.commit()
    db.refresh(log_entry)

    now_threshold = datetime.now().replace(hour=0, minute=0, second=0, microsecond=0)
    results: dict[str, tuple[list[dict], dict]] = {}

    try:
        for spec in (s for s in SOURCES if not s.browser):
            results[spec.key] = await _collect(spec, now_threshold)

        try:
            results.update(await _collect_browser_sources(now_threshold))
        except Exception as e:  # noqa: BLE001 - Playwright assente o browser non installato
            msg = f"Playwright non disponibile: {e}"
            print(msg)
            for spec in (s for s in SOURCES if s.browser):
                results[spec.key] = ([], {"letti": 0, "futuri": 0, "errore": msg})

        remove_retired_sources(db)
        total_saved = save_results(db, [results[s.key][0] for s in SOURCES])

        stats = {key: st for key, (_, st) in results.items()}
        warnings = detect_warnings(stats)
        mit_failed = bool(stats["mit"].get("errore")) or stats["mit"]["letti"] == 0

        log_entry.end_time = datetime.now()
        log_entry.status = "FAILED" if mit_failed else ("PARTIAL" if warnings else "SUCCESS")
        log_entry.records_added = total_saved
        log_entry.details = stats
        log_entry.warnings = warnings or None
        log_entry.error_message = "\n".join(warnings) or None
        db.commit()

        summary = ", ".join(f"{k} {st['futuri']}" for k, st in stats.items())
        print(f"--- SPIDER COMPLETATO ({log_entry.status}): {summary}, nuovi {total_saved} ---")
        for w in warnings:
            print(f"[ATTENZIONE] {w}")
        if mit_failed:
            raise RuntimeError(stats["mit"].get("errore") or "MIT: nessuno sciopero letto")

    except Exception as e:
        db.rollback()
        log_entry.end_time = datetime.now()
        log_entry.status = "FAILED"
        log_entry.error_message = str(e)
        db.commit()
        print(f"--- ERRORE CRITICO SPIDER: {e} ---")
        raise
    finally:
        db.close()
