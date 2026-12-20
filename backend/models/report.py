from datetime import datetime

from sqlalchemy import Column, DateTime, Integer, String, Text

from database import Base


class Report(Base):
    """Segnalazione inviata dal modulo di Supporto."""
    __tablename__ = "reports"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), nullable=False)
    email = Column(String(200), nullable=False)
    message = Column(Text, nullable=False)
    created_at = Column(DateTime, default=datetime.now, nullable=False)
    handled = Column(Integer, default=0)  # 0 = da leggere, 1 = gestita
