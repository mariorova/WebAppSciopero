// Indirizzo del backend. In sviluppo è http://localhost:8000; con Docker il frontend è servito
// dallo stesso dominio del backend, quindi VITE_API_URL è vuoto e le chiamate usano /api/...
export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:8000';

// Restituisce { results, updatedAt }. In caso di errore lancia un'eccezione,
// così l'interfaccia può dire che il backend non risponde invece di mostrare "nessuno sciopero".
export async function getStrikes() {
    const response = await fetch(`${API_URL}/api/scioperi`);
    if (!response.ok) {
        throw new Error(`Errore HTTP: ${response.status}`);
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
            throw new Error(data.detail || 'Errore durante la registrazione');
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
            throw new Error(data.detail || 'Credenziali non valide');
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
    if (!response.ok) throw new Error(`Errore HTTP: ${response.status}`);
    return response.json();
}

export async function deleteMe() {
    const response = await fetch(`${API_URL}/api/auth/me`, {
        method: 'DELETE',
        headers: authHeaders()
    });
    if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.detail || "Impossibile eliminare l'account");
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
    if (!response.ok) throw new Error(data.detail || 'Errore durante il voto');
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
        throw new Error(data.detail || `Errore HTTP: ${response.status}`);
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
        const detail = Array.isArray(data.detail) ? 'Controlla che email e messaggio siano compilati correttamente.' : data.detail;
        throw new Error(detail || 'Invio non riuscito. Riprova tra qualche minuto.');
    }
    return response.json();
}



// --- Preferenze dell'account ("Per me" e calendario) ---
export async function getPreferences() {
    const response = await fetch(`${API_URL}/api/auth/me/preferenze`, { headers: authHeaders() });
    if (!response.ok) throw new Error(`Errore HTTP: ${response.status}`);
    return response.json();
}

export async function savePreferences(prefs) {
    const response = await fetch(`${API_URL}/api/auth/me/preferenze`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify(prefs),
    });
    if (!response.ok) throw new Error(`Errore HTTP: ${response.status}`);
    return response.json();
}

export async function getStrike(id) {
    const response = await fetch(`${API_URL}/api/scioperi/${id}`);
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`Errore HTTP: ${response.status}`);
    return response.json();
}

/** Indirizzo assoluto del calendario da abbonare, con i filtri scelti. */
export function calendarUrl({ luoghi = [], mezzi = [] } = {}) {
    const base = API_URL || window.location.origin;
    const params = new URLSearchParams();
    if (luoghi.length) params.set('luoghi', luoghi.join(','));
    if (mezzi.length) params.set('mezzi', mezzi.join(','));
    const qs = params.toString();
    return `${base}/api/calendario.ics${qs ? `?${qs}` : ''}`;
}
