# Rotte di registrazione, login ed OAuth (Google e Meta)
from fastapi import APIRouter, Depends, HTTPException, status, Request
from fastapi.responses import RedirectResponse
from sqlalchemy.orm import Session
from passlib.context import CryptContext
from datetime import datetime, timedelta
import os
from typing import Literal, Optional

from pydantic import BaseModel, Field
from authlib.integrations.starlette_client import OAuth
from dotenv import load_dotenv

from database import get_db
from models.user import User
from models.source import Vote
from schemas.user_schema import UserCreate, UserLogin, UserResponse, Token
from security import create_access_token, get_current_user, ACCESS_TOKEN_EXPIRE_MINUTES

load_dotenv()

router = APIRouter(tags=["Autenticazione"])

# Configurazione per l'hashing delle password
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

# Le configurazioni JWT (SECRET_KEY, scadenza) sono in security.py e arrivano dal .env

# URL del frontend a cui tornare dopo il login social
FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173")

# Configurazione OAuth (Google e Meta)
oauth = OAuth()

# Google OAuth
oauth.register(
    name="google",
    client_id=os.getenv("GOOGLE_CLIENT_ID"),
    client_secret=os.getenv("GOOGLE_CLIENT_SECRET"),
    server_metadata_url="https://accounts.google.com/.well-known/openid-configuration",
    client_kwargs={"scope": "openid email profile"}
)

# Meta / Facebook OAuth (Aggiornato con scope base public_profile)
oauth.register(
    name="facebook",
    client_id=os.getenv("META_CLIENT_ID"),
    client_secret=os.getenv("META_CLIENT_SECRET"),
    access_token_url="https://graph.facebook.com/v18.0/oauth/access_token",
    authorize_url="https://www.facebook.com/v18.0/dialog/oauth",
    api_base_url="https://graph.facebook.com/v18.0/",
    client_kwargs={"scope": "public_profile"},
)

def unique_username(db: Session, base: str) -> str:
    """Lo username è UNIQUE nel DB: se è già preso aggiunge un numero (mario, mario2, mario3...)."""
    base = (base or "utente").strip().replace(" ", "") or "utente"
    candidate, n = base, 1
    while db.query(User).filter(User.username == candidate).first():
        n += 1
        candidate = f"{base}{n}"
    return candidate

def hash_password(password: str):
    if len(password) > 72:
        password = password[:72]
    return pwd_context.hash(password)

def verify_password(plain_password, hashed_password):
    if len(plain_password) > 72:
        plain_password = plain_password[:72]
    return pwd_context.verify(plain_password, hashed_password)

@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def register(user_data: UserCreate, db: Session = Depends(get_db)):
    existing_user = db.query(User).filter(User.email == user_data.email).first()
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email già registrata nel sistema."
        )
    
    username = unique_username(db, getattr(user_data, "username", None) or user_data.email.split("@")[0])
    
    hashed_pwd = hash_password(user_data.password)
    new_user = User(
        username=username,
        email=user_data.email,
        password_hash=hashed_pwd
    )
    
    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    return new_user

@router.post("/login", response_model=Token)
def login(credentials: UserLogin, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == credentials.email).first()
    
    if not user or not verify_password(credentials.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Credenziali non valide",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    access_token_expires = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = create_access_token(
        data={"sub": user.email}, expires_delta=access_token_expires
    )
    
    return {"access_token": access_token, "token_type": "bearer"}

# --- ROTTE GOOGLE OAUTH ---
@router.get("/google/login")
async def google_login(request: Request):
    redirect_uri = os.getenv("GOOGLE_REDIRECT_URI", "http://localhost:8000/api/auth/google/callback")
    return await oauth.google.authorize_redirect(request, redirect_uri)

@router.get("/google/callback")
async def google_callback(request: Request, db: Session = Depends(get_db)):
    try:
        token = await oauth.google.authorize_access_token(request)
        user_info = token.get("userinfo")
        
        if not user_info:
            raise HTTPException(status_code=400, detail="Autenticazione Google fallita.")
        
        email = user_info.get("email")
        user = db.query(User).filter(User.email == email).first()
        if not user:
            username = unique_username(db, email.split("@")[0])
            dummy_password = hash_password(os.urandom(24).hex())
            user = User(username=username, email=email, password_hash=dummy_password)
            db.add(user)
            db.commit()
            db.refresh(user)
        
        access_token_expires = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
        access_token = create_access_token(data={"sub": user.email}, expires_delta=access_token_expires)
        
        # Il token viaggia nel frammento (#): il browser non lo invia mai al server
        # e non finisce nei log o negli header Referer.
        return RedirectResponse(url=f"{FRONTEND_URL}/#token={access_token}")
        
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Errore OAuth Google: {str(e)}")

# --- ROTTE META / FACEBOOK OAUTH ---
@router.get("/meta/login")
async def meta_login(request: Request):
    redirect_uri = os.getenv("META_REDIRECT_URI", "http://localhost:8000/api/auth/meta/callback")
    return await oauth.facebook.authorize_redirect(request, redirect_uri)

@router.get("/meta/callback")
async def meta_callback(request: Request, db: Session = Depends(get_db)):
    try:
        token = await oauth.facebook.authorize_access_token(request)
        resp = await oauth.facebook.get('me?fields=id,name', token=token)
        user_info = resp.json()
        
        # Genera l'email basandosi sull'ID Facebook poiché lo scope email richiede permessi avanzati
        email = f"{user_info.get('id')}@facebook.com"
        
        user = db.query(User).filter(User.email == email).first()
        if not user:
            username = unique_username(db, user_info.get("name", email.split("@")[0]))
            dummy_password = hash_password(os.urandom(24).hex())
            user = User(username=username, email=email, password_hash=dummy_password)
            db.add(user)
            db.commit()
            db.refresh(user)
        
        access_token_expires = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
        access_token = create_access_token(data={"sub": user.email}, expires_delta=access_token_expires)
        
        # Il token viaggia nel frammento (#): il browser non lo invia mai al server
        # e non finisce nei log o negli header Referer.
        return RedirectResponse(url=f"{FRONTEND_URL}/#token={access_token}")
        
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Errore OAuth Meta: {str(e)}")

# --- PROFILO UTENTE ---
@router.get("/me", response_model=UserResponse)
def read_me(current_user: User = Depends(get_current_user)):
    """Restituisce l'utente collegato al token: serve al frontend per ripristinare la sessione."""
    return current_user

@router.delete("/me", status_code=status.HTTP_204_NO_CONTENT)
def delete_me(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Elimina davvero l'account e i voti dell'utente."""
    db.query(Vote).filter(Vote.user_id == current_user.id).delete()
    db.delete(current_user)
    db.commit()


# --- PREFERENZE ("Per me" e calendario) ---
class TripPlace(BaseModel):
    nome: str = Field(..., min_length=1, max_length=120)
    lat: float = Field(..., ge=35, le=48)
    lon: float = Field(..., ge=6, le=19)


class Trip(BaseModel):
    nome: str = Field(..., min_length=1, max_length=40)
    da: TripPlace
    a: TripPlace
    ora: str = Field("08:00", pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    # quale delle soluzioni proposte l'utente prende di solito (mezzi e linee), per riconoscerla
    percorso: Optional[str] = Field(None, max_length=200)


class Preferences(BaseModel):
    luoghi: list[str] = Field(default_factory=list, max_length=30)
    mezzi: list[str] = Field(default_factory=list, max_length=20)
    lingua: Optional[Literal["it", "en"]] = None
    # None = non cambiare i tragitti salvati (le versioni precedenti del sito non li mandano)
    tragitti: Optional[list[Trip]] = Field(default=None, max_length=5)


@router.get("/me/preferenze", response_model=Preferences)
def read_preferences(current_user: User = Depends(get_current_user)):
    return Preferences(luoghi=current_user.preferred_places or [], mezzi=current_user.preferred_modes or [],
                       lingua=current_user.language, tragitti=current_user.saved_trips or [])


@router.put("/me/preferenze", response_model=Preferences)
def save_preferences(prefs: Preferences, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    current_user.preferred_places = [p.strip()[:60] for p in prefs.luoghi if p.strip()]
    current_user.preferred_modes = [m.strip()[:40] for m in prefs.mezzi if m.strip()]
    if prefs.lingua:
        current_user.language = prefs.lingua
    if prefs.tragitti is not None:
        current_user.saved_trips = [t.model_dump() for t in prefs.tragitti]
    db.commit()
    return Preferences(luoghi=current_user.preferred_places, mezzi=current_user.preferred_modes,
                       lingua=current_user.language, tragitti=current_user.saved_trips or [])
