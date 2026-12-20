# Modello tabella scioperi

from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, JSON, Boolean
from sqlalchemy.orm import relationship
from datetime import datetime
from database import Base
from models.source import Source  # Import essenziale per registrare la relazione

class Strike(Base):
    __tablename__ = "strikes"

    id = Column(Integer, primary_key=True, index=True)
    city = Column(String, index=True, nullable=False)          # Città (es. Milano, Roma)
    sector = Column(String, index=True, nullable=False)        # Settore (es. TPL, Treni)[cite: 4]
    start_time = Column(DateTime, nullable=False)              # Data e ora inizio[cite: 4]
    end_time = Column(DateTime, nullable=False)                # Data e ora fine[cite: 4]
    description = Column(String, nullable=False)               # Motivazione / descrizione sintetica[cite: 4]
    affected_lines = Column(JSON, nullable=True)
    # Impronta stabile (hash di fonte + date + città + settore + descrizione):
    # permette allo spider di aggiornare i record senza cambiare l'ID a ogni giro.
    fingerprint = Column(String(64), index=True, nullable=True)

    # Dati strutturati (oggi arrivano dal portale MIT; per le altre fonti restano vuoti)
    region = Column(String, nullable=True, index=True)          # Regione (es. Campania)
    province = Column(String, nullable=True)                    # Provincia (es. Napoli)
    company = Column(String, nullable=True)                     # Azienda coinvolta (es. ANM DI NAPOLI)
    category = Column(String, nullable=True)                    # Categoria di personale come scritta dal MIT
    unions = Column(String, nullable=True)                      # Sindacati proclamanti
    modality = Column(String, nullable=True)                    # Modalità/orari (es. 4 ORE: DALLE 11.00 ALLE 15.00)
    relevance = Column(String, nullable=True)                   # Nazionale, Regionale, Locale...
    notes = Column(String, nullable=True)
    mit_sector = Column(String, nullable=True)                  # Settore originale del MIT
    has_time = Column(Boolean, nullable=True, default=False)    # True se start/end hanno una fascia oraria precisa
    proclaimed_on = Column(DateTime, nullable=True)             # Data di proclamazione (MIT)
    # "programmato" oppure "revocato" (il MIT include revoche, sospensioni e differimenti)
    status = Column(String, nullable=True, default="programmato")
    # Avvisi delle aziende: quando sono stati pubblicati e dove leggerli
    published_at = Column(DateTime, nullable=True)
    link = Column(String, nullable=True)
    
    source_id = Column(Integer, ForeignKey("sources.id"), nullable=False, default=1)
    source = relationship("Source", back_populates="strikes")