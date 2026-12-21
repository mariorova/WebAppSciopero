# Modello tabella utenti

from sqlalchemy import Column, Integer, String, DateTime, JSON
from datetime import datetime
from database import Base

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String, unique=True, index=True, nullable=False)
    email = Column(String, unique=True, index=True, nullable=False)
    password_hash = Column(String, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    # Preferenze per il filtro "Per me" e il calendario: regioni/città e settori
    preferred_places = Column(JSON, nullable=True)   # es. ["Lazio", "Roma"]
    preferred_modes = Column(JSON, nullable=True)    # es. ["TPL", "Ferroviario"]
    language = Column(String(5), nullable=True)      # "it" o "en": lingua del sito scelta dall'utente
    saved_trips = Column(JSON, nullable=True)        # tragitti abituali: [{nome, da, a, ora}]
