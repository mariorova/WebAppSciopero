import { useState } from 'react';
import { X, Plus, CalendarPlus, Copy, Check, LogOut, Trash2, User } from 'lucide-react';
import { REGIONS, sectors } from '../lib/strikes';
import { useLang } from '../lib/i18n';
import { usePrefs, usePageTitle, isForMe, PASSENGER_SECTORS } from '../lib/prefs';
import { calendarUrl } from '../services/api';

const CITIES = ['Roma', 'Milano', 'Napoli', 'Torino', 'Firenze', 'Bologna', 'Venezia', 'Genova', 'Bari', 'Palermo', 'Catania', 'Cagliari', 'Verona', 'Padova', 'Trieste'];

export default function AccountPage({ strikes, isLoggedIn, email, onLogin, onLogout, onDeleteAccount }) {
  const { t } = useLang();
  usePageTitle(t('Le tue preferenze', 'Your preferences'));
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
      window.prompt(t('Copia l’indirizzo del calendario', 'Copy the calendar address'), url);
    }
  };

  return (
    <div className="page page-account">
      <div className="page-intro">
        <h1>{t('Le tue preferenze', 'Your preferences')}</h1>
        <p>
          {t(
            'Scegli dove viaggi e con quali mezzi: il tabellone potrà mostrare solo gli scioperi che ti riguardano e potrai abbonarti al calendario.',
            'Choose where you travel and how: the board can show only the strikes that affect you, and you can subscribe to a calendar.',
          )}{' '}
          {isLoggedIn
            ? t('Preferenze e lingua sono salvate sul tuo account.', 'Your preferences and language are saved to your account.')
            : t('Le preferenze restano in questo browser.', 'Your preferences stay in this browser.')}
        </p>
      </div>

      <section className="account-card" aria-labelledby="pref-places">
        <h2 id="pref-places">{t('Dove viaggi', 'Where you travel')}</h2>
        <p className="account-help">{t('Aggiungi regioni o città. Gli scioperi nazionali compaiono sempre.', 'Add regions or cities. Nationwide strikes always appear.')}</p>
        <ul className="pill-list">
          {prefs.luoghi.map((p) => (
            <li key={p} className="pill">
              {p}
              <button type="button" onClick={() => removePlace(p)} aria-label={t(`Togli ${p}`, `Remove ${p}`)}><X size={14} /></button>
            </li>
          ))}
          {prefs.luoghi.length === 0 && <li className="account-help">{t('Nessun luogo: vedrai gli scioperi di tutta Italia.', 'No places yet: you will see strikes across all of Italy.')}</li>}
        </ul>
        <form className="add-place" onSubmit={(e) => { e.preventDefault(); addPlace(place); }}>
          <label className="field">
            <span>{t('Aggiungi una regione o una città', 'Add a region or a city')}</span>
            <input list="account-places" value={place} onChange={(e) => setPlace(e.target.value)} placeholder="Lazio, Milano…" />
            <datalist id="account-places">
              {[...REGIONS, ...CITIES].map((p) => <option key={p} value={p} />)}
            </datalist>
          </label>
          <button type="submit" className="btn"><Plus size={16} aria-hidden="true" /> {t('Aggiungi', 'Add')}</button>
        </form>
      </section>

      <section className="account-card" aria-labelledby="pref-modes">
        <h2 id="pref-modes">{t('Con quali mezzi', 'Which transport')}</h2>
        <p className="account-help">
          {t(
            `Se non ne scegli nessuno contano tutti i mezzi per passeggeri (${PASSENGER_SECTORS.length}): restano esclusi merci e autostrade.`,
            `If you choose none, all passenger transport counts (${PASSENGER_SECTORS.length}): freight and motorways are left out.`,
          )}
        </p>
        <div className="chips chips--plain">
          {sectors().map((s) => (
            <button key={s.value} type="button" className={`chip ${prefs.mezzi.includes(s.value) ? 'chip--on' : ''}`}
              aria-pressed={prefs.mezzi.includes(s.value)} onClick={() => toggleMode(s.value)}>
              {s.label}
            </button>
          ))}
        </div>
        <p className="account-summary">
          {t('Con queste scelte ti riguardano', 'With these choices,')} <strong>{count}</strong>{' '}
          {count === 1 ? t('sciopero in programma.', 'scheduled strike affects you.') : t('scioperi in programma.', 'scheduled strikes affect you.')}
        </p>
      </section>

      <section className="account-card" aria-labelledby="pref-calendar">
        <h2 id="pref-calendar">{t('Calendario degli scioperi', 'Strike calendar')}</h2>
        <p className="account-help">
          {t(
            'Abbonati una volta sola: gli scioperi che ti riguardano compaiono nel calendario del telefono e si aggiornano da soli, anche quelli annunciati in seguito o revocati. Non serve un account.',
            'Subscribe once: the strikes that affect you appear in your phone’s calendar and update by themselves, including those announced later or called off. No account needed.',
          )}
        </p>
        <div className="calendar-actions">
          <a className="btn btn--primary" href={google} target="_blank" rel="noreferrer">
            <CalendarPlus size={17} aria-hidden="true" /> Google Calendar
          </a>
          <a className="btn" href={webcal}>
            <CalendarPlus size={17} aria-hidden="true" /> {t('iPhone, Mac e Outlook', 'iPhone, Mac and Outlook')}
          </a>
          <button type="button" className="btn" onClick={copy}>
            {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
            {copied ? t('Indirizzo copiato', 'Address copied') : t('Copia indirizzo', 'Copy address')}
          </button>
        </div>
        <code className="calendar-url">{url}</code>
        {isLocal && (
          <p className="nearby-warning">
            {t(
              'Il sito gira sul tuo computer: Google Calendar e il telefono non possono raggiungere questo indirizzo. Funziona il calendario del Mac; gli altri funzioneranno quando il sito sarà pubblicato online.',
              'The site is running on your computer: Google Calendar and your phone cannot reach this address. The Mac calendar works; the others will work once the site is online.',
            )}
          </p>
        )}
      </section>

      <section className="account-card" aria-labelledby="pref-account">
        <h2 id="pref-account">Account</h2>
        {isLoggedIn ? (
          <>
            <p className="account-user"><User size={16} aria-hidden="true" /> {email}</p>
            <div className="calendar-actions">
              <button type="button" className="btn" onClick={onLogout}><LogOut size={16} aria-hidden="true" /> {t('Esci', 'Sign out')}</button>
              <button type="button" className="btn btn--danger" onClick={onDeleteAccount}><Trash2 size={16} aria-hidden="true" /> {t('Elimina account', 'Delete account')}</button>
            </div>
          </>
        ) : (
          <>
            <p className="account-help">{t('Con un account le preferenze valgono su tutti i tuoi dispositivi e puoi confermare gli avvisi non ancora ufficiali.', 'With an account your preferences follow you on every device, and you can confirm unofficial notices.')}</p>
            <button type="button" className="btn btn--primary" onClick={onLogin}>{t('Accedi o registrati', 'Sign in or sign up')}</button>
          </>
        )}
      </section>
    </div>
  );
}
