// Indirizzo del backend. In sviluppo è http://localhost:8000; con Docker il frontend è servito
// dallo stesso dominio del backend, quindi VITE_API_URL è vuoto e le chiamate usano /api/...
import { getLang, tr } from '../lib/i18n';

export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:8000';

// Messaggi di errore del server (in italiano) tradotti per chi usa il sito in inglese
const SERVER_MESSAGES = {
    'Email già registrata nel sistema.': 'This email is already registered.',
    'Credenziali non valide': 'Wrong email or password.',
    'Autenticazione Google fallita.': 'Google sign-in failed.',
    'Credenziali di autenticazione non valide o mancanti': 'Your session has expired: please sign in again.',
    'Troppe richieste effettuate da questo indirizzo IP. Riprova tra qualche minuto.': 'Too many attempts from this connection. Try again in a few minutes.',
    'Sciopero non trovato': 'Strike not found',
    'Fonte non trovata': 'Source not found',
    'Il calcolo del percorso non è disponibile in questo momento': 'Journey planning is not available right now',
    'Ricerca dei luoghi non disponibile': 'Place search is not available',
    'Partenza e arrivo coincidono': 'Start and destination are the same',
    'Il tragitto deve essere in Italia': 'The journey must be in Italy',
};
function serverMessage(detail) {
    if (!detail || typeof detail !== 'string') return detail;
    return getLang() === 'en' ? SERVER_MESSAGES[detail] || detail : detail;
}
const httpError = (status) => tr(`Errore HTTP: ${status}`, `HTTP error: ${status}`);

// Restituisce { results, updatedAt }. In caso di errore lancia un'eccezione,
// così l'interfaccia può dire che il backend non risponde invece di mostrare "nessuno sciopero".
export async function getStrikes() {
    const response = await fetch(`${API_URL}/api/scioperi?lang=${getLang()}`);
    if (!response.ok) {
        throw new Error(httpError(response.status));
    }
    const data = await response.json();
    if (data && Array.isArray(data.results)) {
        return { results: data.results, updatedAt: data.aggiornato_alle || null };
    }
    return { results: Array.isArray(data) ? data : [], updatedAt: null };
}

export async function registerUser(email, password, name = '') {
    try {
        const username = (name || email.split('@')[0]).trim();
        const response = await fetch(`${API_URL}/api/auth/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, email, password })
        });
        const data = await response.json();
        if (!response.ok) {
            throw new Error(serverMessage(data.detail) || tr('Errore durante la registrazione', 'Sign-up failed'));
        }
        return data;
    } catch (error) {
        console.error("Register error:", error);
        throw error;
    }
}

export async function loginUser(email, password) {
    try {
        const response = await fetch(`${API_URL}/api/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
        });
        const data = await response.json();
        if (!response.ok) {
            throw new Error(serverMessage(data.detail) || tr('Credenziali non valide', 'Wrong email or password.'));
        }
        return data;
    } catch (error) {
        console.error("Login error:", error);
        throw error;
    }
}

// --- Sessione utente -------------------------------------------------------

const TOKEN_KEY = 'token';

export function getToken() {
    return localStorage.getItem(TOKEN_KEY);
}

export function saveToken(token) {
    localStorage.setItem(TOKEN_KEY, token);
}

export function clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem('user');
}

function authHeaders() {
    const token = getToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
}

// Restituisce l'utente collegato al token salvato, oppure null se il token manca o è scaduto
export async function getMe() {
    if (!getToken()) return null;
    const response = await fetch(`${API_URL}/api/auth/me`, { headers: authHeaders() });
    if (response.status === 401) {
        clearSession();
        return null;
    }
    if (!response.ok) throw new Error(httpError(response.status));
    return response.json();
}

export async function deleteMe() {
    const response = await fetch(`${API_URL}/api/auth/me`, {
        method: 'DELETE',
        headers: authHeaders()
    });
    if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(serverMessage(data.detail) || tr("Impossibile eliminare l'account", 'The account could not be deleted'));
    }
    clearSession();
}

export async function voteSource(sourceId, isReliable = true) {
    const response = await fetch(`${API_URL}/api/fonti/${sourceId}/voti`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ is_reliable: isReliable })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(serverMessage(data.detail) || tr('Errore durante il voto', 'Your vote was not saved'));
    return data;
}

export function oauthLoginUrl(provider) {
    // provider: 'google' oppure 'meta'
    return `${API_URL}/api/auth/${provider}/login`;
}


// --- Fermate vicine (il backend interroga Transitous e restituisce solo le più vicine) ---
export async function getNearbyStops(lat, lon) {
    const response = await fetch(`${API_URL}/api/fermate?lat=${lat}&lon=${lon}`);
    if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(serverMessage(data.detail) || httpError(response.status));
    }
    return response.json();
}


// --- Segnalazioni dal modulo di Supporto ---
export async function sendReport({ name, email, message }) {
    const response = await fetch(`${API_URL}/api/segnalazioni`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, message }),
    });
    if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        const detail = Array.isArray(data.detail)
            ? tr('Controlla che email e messaggio siano compilati correttamente.', 'Check that the email and message are filled in correctly.')
            : serverMessage(data.detail);
        throw new Error(detail || tr('Invio non riuscito. Riprova tra qualche minuto.', 'Sending failed. Try again in a few minutes.'));
    }
    return response.json();
}



// --- Preferenze dell'account ("Per me" e calendario) ---
export async function getPreferences() {
    const response = await fetch(`${API_URL}/api/auth/me/preferenze`, { headers: authHeaders() });
    if (!response.ok) throw new Error(httpError(response.status));
    return response.json();
}

export async function savePreferences(prefs) {
    const response = await fetch(`${API_URL}/api/auth/me/preferenze`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify(prefs),
    });
    if (!response.ok) throw new Error(httpError(response.status));
    return response.json();
}

export async function getStrike(id) {
    const response = await fetch(`${API_URL}/api/scioperi/${id}?lang=${getLang()}`);
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(httpError(response.status));
    return response.json();
}

/** Indirizzo assoluto del calendario da abbonare, con i filtri scelti. */
export function calendarUrl({ luoghi = [], mezzi = [] } = {}) {
    const base = API_URL || window.location.origin;
    const params = new URLSearchParams();
    if (luoghi.length) params.set('luoghi', luoghi.join(','));
    if (mezzi.length) params.set('mezzi', mezzi.join(','));
    if (getLang() === 'en') params.set('lang', 'en');
    const qs = params.toString();
    return `${base}/api/calendario.ics${qs ? `?${qs}` : ''}`;
}

/** Stato delle fonti dopo l'ultimo giro dello spider (pubblico). */
export async function getSourcesStatus() {
    const response = await fetch(`${API_URL}/api/logs/stato`);
    if (!response.ok) throw new Error(tr('Stato delle fonti non disponibile', 'Source status unavailable'));
    return response.json();
}


// --- Il mio tragitto ---
export async function searchPlaces(q, { signal } = {}) {
    const params = new URLSearchParams({ q, lang: getLang() });
    const response = await fetch(`${API_URL}/api/tragitto/luoghi?${params}`, { signal });
    if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(serverMessage(data.detail) || httpError(response.status));
    }
    return (await response.json()).risultati;
}

export async function checkJourney({ da, a, ora, mezzi }) {
    const params = new URLSearchParams({ da: `${da.lat},${da.lon}`, a: `${a.lat},${a.lon}`, ora, lang: getLang() });
    if (mezzi) params.set('mezzi', mezzi);
    const response = await fetch(`${API_URL}/api/tragitto?${params}`);
    if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(serverMessage(data.detail) || httpError(response.status));
    }
    return response.json();
}
