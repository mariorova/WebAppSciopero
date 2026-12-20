from typing import Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from database import get_db
from models.spider_log import SpiderLog

router = APIRouter(prefix="/api/logs", tags=["Monitoraggio Log"])


def _serialize(log: SpiderLog) -> dict:
    return {
        "id": log.id,
        "start_time": log.start_time,
        "end_time": log.end_time,
        "status": log.status,
        "records_added": log.records_added,
        "error_message": log.error_message,
        "fonti": log.details or {},
        "avvisi": log.warnings or [],
    }


@router.get("", status_code=status.HTTP_200_OK)
def get_spider_logs(
    limit: int = Query(20, ge=1, le=100),
    status_filter: Optional[str] = Query(None, description="Filtra per stato (SUCCESS, PARTIAL, FAILED)"),
    db: Session = Depends(get_db),
):
    query = db.query(SpiderLog)
    if status_filter:
        query = query.filter(SpiderLog.status.ilike(f"%{status_filter}%"))
    return [_serialize(log) for log in query.order_by(SpiderLog.start_time.desc()).limit(limit).all()]


@router.get("/stato", status_code=status.HTTP_200_OK)
def get_sources_health(db: Session = Depends(get_db)):
    """
    Stato delle fonti nell'ultimo giro completato: quanti avvisi ha letto ciascuna e le anomalie.
    Pensato per un controllo rapido: se "da_controllare" non è vuoto, uno scraper va sistemato.
    """
    last = (
        db.query(SpiderLog)
        .filter(SpiderLog.status != "RUNNING")
        .order_by(SpiderLog.start_time.desc())
        .first()
    )
    if not last:
        return {"ultimo_giro": None, "fonti": {}, "da_controllare": [], "riepilogo": []}
    from scraper.spider import SOURCES  # import qui: lo spider importa Playwright solo quando serve

    details = last.details or {}
    warnings = last.warnings or ([last.error_message] if last.status == "FAILED" and last.error_message else [])
    # Riepilogo leggibile per la pagina Supporto: una riga per fonte, "da controllare" se ha un avviso
    summary = [
        {
            "chiave": spec.key,
            "nome": spec.name,
            "ok": not details[spec.key].get("errore") and not any(w.startswith(spec.name) for w in warnings),
        }
        for spec in SOURCES
        if spec.key in details
    ]
    return {
        "ultimo_giro": last.end_time or last.start_time,
        "esito": last.status,
        "fonti": details,
        "da_controllare": warnings,
        "riepilogo": summary,
    }
