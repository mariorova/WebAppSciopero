import time
from fastapi import Request, HTTPException, status
from collections import defaultdict

# Dizionario in memoria per tracciare le richieste per singolo IP: {ip: [timestamp]}
_request_counts = defaultdict(list)

# Parametri configurabili
RATE_LIMIT_WINDOW = 60      # Finestra temporale in secondi (1 minuto)
MAX_REQUESTS_GENERAL = 120  # Max richieste generali consentite al minuto
MAX_REQUESTS_AUTH = 10      # Max tentativi di login/auth consentiti al minuto

def check_rate_limit(request: Request):
    client_ip = request.client.host if request.client else "unknown"
    now = time.time()
    
    # Limite più rigido solo sui tentativi di login/registrazione (contro gli attacchi a forza bruta).
    # /api/auth/me viene chiamato a ogni caricamento pagina e resta nel limite generale.
    path = request.url.path.rstrip("/")
    is_auth_route = request.method == "POST" and path in ("/api/auth/login", "/api/auth/register")
    max_allowed = MAX_REQUESTS_AUTH if is_auth_route else MAX_REQUESTS_GENERAL

    # Contatori separati per login e per il resto, così la navigazione non consuma i tentativi di login
    bucket = f"{client_ip}:auth" if is_auth_route else client_ip

    # Rimuove i timestamp scaduti fuori dalla finestra temporale
    timestamps = _request_counts[bucket]
    _request_counts[bucket] = [t for t in timestamps if now - t < RATE_LIMIT_WINDOW]

    if len(_request_counts[bucket]) >= max_allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Troppe richieste effettuate da questo indirizzo IP. Riprova tra qualche minuto."
        )

    _request_counts[bucket].append(now)