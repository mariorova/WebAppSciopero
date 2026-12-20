import { useState } from 'react';
import { X, Plus, CalendarPlus, Copy, Check, LogOut, Trash2, User } from 'lucide-react';
import { SECTORS, REGIONS } from '../lib/strikes';
import { usePrefs, usePageTitle, isForMe, PASSENGER_SECTORS } from '../lib/prefs';
import { calendarUrl } from '../services/api';

const CITIES = ['Roma', 'Milano', 'Napoli', 'Torino', 'Firenze', 'Bologna', 'Venezia', 'Genova', 'Bari', 'Palermo', 'Catania', 'Cagliari', 'Verona', 'Padova', 'Trieste'];

export default function AccountPage({ strikes, isLoggedIn, email, onLogin, onLogout, onDeleteAccount }) {
  usePageTitle('Le tue preferenze');
  const { prefs, setPrefs } = usePrefs();
  const [place, setPlace] = useState('');
  const [copied, setCopied] = useState(false);

  const addPlace = (value) => {
    const v = value.trim();
    if (!v) return;
    const match = [...REGIONS, ...CITIES].find((p) => p.toLowerCase() === v.toLowerCase()) || v;
    if (!prefs.luoghi.includes(match)) setPrefs({ ...prefs, luoghi: [...prefs.luoghi, match] });
    setPlace('');
  };
  const removePlace = (p) => setPrefs({ ...prefs, luoghi: prefs.luoghi.filter((x) => x !== p) });
  const toggleMode = (m) =>
    setPrefs({ ...prefs, mezzi: prefs.mezzi.includes(m) ? prefs.mezzi.filter((x) => x !== m) : [...prefs.mezzi, m] });

  const url = calendarUrl(prefs);
  const webcal = url.replace(/^https?:/, 'webcal:');
  const google = `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`;
  const isLocal = /localhost|127\.0\.0\.1/.test(url);
  const count = strikes.filter((s) => isForMe(s, prefs)).length;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt('Copia l’indirizzo del calendario', url);
    }
  };

  return (
    <div className="page page-account">
      <div className="page-intro">
        <h1>Le tue preferenze</h1>
        <p>
          Scegli dove viaggi e con quali mezzi: il tabellone potrà mostrare solo gli scioperi che ti riguardano e
          potrai abbonarti al calendario. {isLoggedIn ? 'Le preferenze sono salvate sul tuo account.' : 'Le preferenze restano in questo browser.'}
        </p>
      </div>

      <section className="account-card" aria-labelledby="pref-places">
        <h2 id="pref-places">Dove viaggi</h2>
        <p className="account-help">Aggiungi regioni o città. Gli scioperi nazionali compaiono sempre.</p>
        <ul className="pill-list">
          {prefs.luoghi.map((p) => (
            <li key={p} className="pill">
              {p}
              <button type="button" onClick={() => removePlace(p)} aria-label={`Togli ${p}`}><X size={14} /></button>
            </li>
          ))}
          {prefs.luoghi.length === 0 && <li className="account-help">Nessun luogo: vedrai gli scioperi di tutta Italia.</li>}
        </ul>
        <form className="add-place" onSubmit={(e) => { e.preventDefault(); addPlace(place); }}>
          <label className="field">
            <span>Aggiungi una regione o una città</span>
            <input list="account-places" value={place} onChange={(e) => setPlace(e.target.value)} placeholder="Lazio, Milano…" />
            <datalist id="account-places">
              {[...REGIONS, ...CITIES].map((p) => <option key={p} value={p} />)}
            </datalist>
          </label>
          <button type="submit" className="btn"><Plus size={16} aria-hidden="true" /> Aggiungi</button>
        </form>
      </section>

      <section className="account-card" aria-labelledby="pref-modes">
        <h2 id="pref-modes">Con quali mezzi</h2>
        <p className="account-help">
          Se non ne scegli nessuno contano tutti i mezzi per passeggeri ({PASSENGER_SECTORS.length}): restano esclusi merci e autostrade.
        </p>
        <div className="chips chips--plain">
          {SECTORS.map((s) => (
            <button key={s.value} type="button" className={`chip ${prefs.mezzi.includes(s.value) ? 'chip--on' : ''}`}
              aria-pressed={prefs.mezzi.includes(s.value)} onClick={() => toggleMode(s.value)}>
              {s.label}
            </button>
          ))}
        </div>
        <p className="account-summary">
          Con queste scelte ti riguardano <strong>{count}</strong> {count === 1 ? 'sciopero' : 'scioperi'} in programma.
        </p>
      </section>

      <section className="account-card" aria-labelledby="pref-calendar">
        <h2 id="pref-calendar">Calendario degli scioperi</h2>
        <p className="account-help">
          Abbonati una volta sola: gli scioperi che ti riguardano compaiono nel calendario del telefono e si aggiornano
          da soli, anche quelli annunciati in seguito o revocati. Non serve un account.
        </p>
        <div className="calendar-actions">
          <a className="btn btn--primary" href={google} target="_blank" rel="noreferrer">
            <CalendarPlus size={17} aria-hidden="true" /> Google Calendar
          </a>
          <a className="btn" href={webcal}>
            <CalendarPlus size={17} aria-hidden="true" /> iPhone, Mac e Outlook
          </a>
          <button type="button" className="btn" onClick={copy}>
            {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
            {copied ? 'Indirizzo copiato' : 'Copia indirizzo'}
          </button>
        </div>
        <code className="calendar-url">{url}</code>
        {isLocal && (
          <p className="nearby-warning">
            Il sito gira sul tuo computer: Google Calendar e il telefono non possono raggiungere questo indirizzo. Funziona
            il calendario del Mac; gli altri funzioneranno quando il sito sarà pubblicato online.
          </p>
        )}
      </section>

      <section className="account-card" aria-labelledby="pref-account">
        <h2 id="pref-account">Account</h2>
        {isLoggedIn ? (
          <>
            <p className="account-user"><User size={16} aria-hidden="true" /> {email}</p>
            <div className="calendar-actions">
              <button type="button" className="btn" onClick={onLogout}><LogOut size={16} aria-hidden="true" /> Esci</button>
              <button type="button" className="btn btn--danger" onClick={onDeleteAccount}><Trash2 size={16} aria-hidden="true" /> Elimina account</button>
            </div>
          </>
        ) : (
          <>
            <p className="account-help">Con un account le preferenze valgono su tutti i tuoi dispositivi e puoi confermare gli avvisi non ancora ufficiali.</p>
            <button type="button" className="btn btn--primary" onClick={onLogin}>Accedi o registrati</button>
          </>
        )}
      </section>
    </div>
  );
}
