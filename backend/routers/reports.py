from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.orm import Session

from database import get_db
from models.report import Report
from security import require_admin

router = APIRouter(tags=["Segnalazioni"])


class ReportIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: EmailStr
    message: str = Field(min_length=5, max_length=4000)


@router.post("", status_code=status.HTTP_201_CREATED)
def create_report(data: ReportIn, db: Session = Depends(get_db)):
    """Salva una segnalazione dal modulo di Supporto."""
    report = Report(name=data.name.strip(), email=data.email, message=data.message.strip())
    db.add(report)
    db.commit()
    return {"id": report.id, "message": "Segnalazione ricevuta."}


@router.get("", dependencies=[Depends(require_admin)])
def list_reports(db: Session = Depends(get_db)):
    """Elenco delle segnalazioni (richiede l'header X-Admin-Token)."""
    return [
        {"id": r.id, "nome": r.name, "email": r.email, "messaggio": r.message,
         "ricevuta": r.created_at, "gestita": bool(r.handled)}
        for r in db.query(Report).order_by(Report.created_at.desc()).limit(200).all()
    ]


@router.post("/{report_id}/gestita", dependencies=[Depends(require_admin)])
def mark_handled(report_id: int, db: Session = Depends(get_db)):
    r = db.get(Report, report_id)
    if r:
        r.handled = 1
        db.commit()
    return {"ok": bool(r)}
