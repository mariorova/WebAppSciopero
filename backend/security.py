# Configurazione centralizzata di JWT e autenticazione.
# La chiave segreta arriva SOLO dal file .env: niente più valori scritti nel codice.
import os
import secrets
import logging
from datetime import datetime, timedelta

from dotenv import load_dotenv
from fastapi import Depends, Header, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from jose import jwt, JWTError
from sqlalchemy.orm import Session

from database import get_db
from models.user import User

load_dotenv()
logger = logging.getLogger("security")

SECRET_KEY = os.getenv("SECRET_KEY")
if not SECRET_KEY:
    # Senza SECRET_KEY generiamo una chiave casuale: l'app funziona, ma i token
    # scadono a ogni riavvio del server. In produzione impostala sempre nel .env.
    SECRET_KEY = secrets.token_urlsafe(64)
    logger.warning("SECRET_KEY non impostata nel .env: uso una chiave temporanea.")

ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "60"))

# Token per le operazioni di amministrazione (es. avvio manuale dello spider).
# Se non è impostato, quelle rotte restano disattivate.
ADMIN_TOKEN = os.getenv("ADMIN_TOKEN")

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")


def create_access_token(data: dict, expires_delta: timedelta | None = None) -> str:
    to_encode = data.copy()
    expire = datetime.utcnow() + (expires_delta or timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES))
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)


def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)) -> User:
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Credenziali di autenticazione non valide o mancanti",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        email = payload.get("sub")
        if email is None:
            raise credentials_exception
    except JWTError:
        raise credentials_exception

    user = db.query(User).filter(User.email == email).first()
    if user is None:
        raise credentials_exception
    return user


def require_admin(x_admin_token: str | None = Header(default=None)) -> None:
    """Protegge le rotte di amministrazione con l'header X-Admin-Token."""
    if not ADMIN_TOKEN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Operazione disattivata: imposta ADMIN_TOKEN nel file .env per abilitarla.",
        )
    if not x_admin_token or not secrets.compare_digest(x_admin_token, ADMIN_TOKEN):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Token amministratore non valido.")
