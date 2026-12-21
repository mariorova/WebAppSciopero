import os
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.sessions import SessionMiddleware
from fastapi.responses import JSONResponse
from dotenv import load_dotenv

load_dotenv()

# Importa database e modelli per assicurarsi che le tabelle vengano create
from database import engine, Base
from security import SECRET_KEY
from models import user, strike, source, spider_log, report  # noqa: F401 (registrano le tabelle)

# Importa i router del progetto
from routers import auth, sources, strikes, logs, nearby, reports, calendar, journey
# Importa lo scheduler dello spider
from scraper.scheduler import start_scheduler, stop_scheduler
# Importa il rate limiter
from middleware.rate_limiter import check_rate_limit

# Crea le tabelle nel database all'avvio se non esistono già
Base.metadata.create_all(bind=engine)

def _add_missing_columns():
    """
    Mini-migrazione: create_all() non modifica le tabelle già esistenti, quindi aggiungiamo
    a mano le colonne nuove del modello che mancano nel database (es. fingerprint, region...).
    """
    from sqlalchemy import inspect, text
    inspector = inspect(engine)
    for table in Base.metadata.sorted_tables:
        if not inspector.has_table(table.name):
            continue
        existing = {c["name"] for c in inspector.get_columns(table.name)}
        for column in table.columns:
            if column.name in existing:
                continue
            col_type = column.type.compile(dialect=engine.dialect)
            with engine.begin() as conn:
                conn.execute(text(f'ALTER TABLE {table.name} ADD COLUMN {column.name} {col_type}'))
                if column.index:
                    conn.execute(text(f'CREATE INDEX IF NOT EXISTS ix_{table.name}_{column.name} ON {table.name} ({column.name})'))
            print(f"[MIGRAZIONE] Aggiunta colonna {table.name}.{column.name}")

_add_missing_columns()

# Definizione del ciclo di vita per avviare lo spider in background all'avvio dell'app e fermarlo alla chiusura
@asynccontextmanager
async def lifespan(app: FastAPI):
    # RUN_SCHEDULER=false: lo spider non parte dentro il server web (test, oppure Docker con il
    # processo "spider" separato, vedi scraper/worker.py)
    run_scheduler = os.getenv("RUN_SCHEDULER", "true").lower() not in ("0", "false", "no")
    if run_scheduler:
        start_scheduler()
    yield
    if run_scheduler:
        stop_scheduler()

app = FastAPI(
    title="WebApp Sciopero Mezzi Italia",
    description="API per la gestione e il monitoraggio degli scioperi dei trasporti in Italia",
    version="1.0.0",
    lifespan=lifespan
)

# Middleware di Rate Limiting globale basato su IP (esclude la documentazione Swagger)
@app.middleware("http")
async def rate_limit_middleware(request: Request, call_next):
    if request.url.path not in ["/docs", "/openapi.json", "/redoc"]:
        try:
            check_rate_limit(request)
        except HTTPException as e:
            return JSONResponse(status_code=e.status_code, content={"detail": e.detail})
    
    response = await call_next(request)
    return response

# SessionMiddleware richiesto da Authlib per il flusso OAuth
app.add_middleware(
    SessionMiddleware, 
    secret_key=SECRET_KEY
)

# Configurazione CORS esplicita per il frontend sulla porta 5173
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(","),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Inclusione dei router con i rispettivi prefissi
app.include_router(auth.router, prefix="/api/auth", tags=["Autenticazione"])
app.include_router(strikes.router, prefix="/api/scioperi", tags=["Scioperi"])
app.include_router(sources.router, prefix="/api/fonti", tags=["Fonti"])
app.include_router(logs.router, prefix="", tags=["Monitoraggio Log"])
app.include_router(nearby.router, prefix="/api/fermate", tags=["Fermate vicine"])
app.include_router(reports.router, prefix="/api/segnalazioni", tags=["Segnalazioni"])
app.include_router(calendar.router, prefix="/api", tags=["Calendario"])
app.include_router(journey.router, prefix="/api/tragitto", tags=["Il mio tragitto"])

@app.get("/")
def read_root():
    return {"message": "Benvenuto nelle API di WebApp Sciopero Mezzi Italia! Il backend è attivo e operativo."}