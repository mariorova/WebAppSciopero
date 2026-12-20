import { NavLink, Link } from 'react-router-dom';
import { Sun, Moon, User } from 'lucide-react';
import { useLang, LANGS } from '../lib/i18n';

/** Marchio: le iniziali su due palette, come il numero di binario. */
function Wordmark() {
  return (
    <span className="wordmark">
      <span className="wordmark-flaps" aria-hidden="true">
        <span className="flap">S</span>
        <span className="flap flap--accent">F</span>
      </span>
      <span className="wordmark-text">Scioperi<b>Facili</b></span>
    </span>
  );
}

const LANG_NAMES = { it: 'Italiano', en: 'English' };

/** Selettore della lingua: IT | EN, con la lingua attiva evidenziata */
function LangSwitch() {
  const { lang, setLang, t } = useLang();
  return (
    <div className="lang-switch" role="group" aria-label={t('Lingua', 'Language')}>
      {LANGS.map((code) => (
        <button
          key={code}
          type="button"
          lang={code}
          className={lang === code ? 'is-on' : ''}
          aria-pressed={lang === code}
          aria-label={LANG_NAMES[code]}
          title={LANG_NAMES[code]}
          onClick={() => setLang(code)}
        >
          {code.toUpperCase()}
        </button>
      ))}
    </div>
  );
}

export default function Navbar({ isDarkMode, setIsDarkMode, onLogin, isLoggedIn, email }) {
  const { t } = useLang();
  const username = email ? email.split('@')[0] : '';
  const tabs = [
    { to: '/', label: t('Tabellone', 'Departures'), end: true },
    { to: '/scioperi', label: t('Tutti gli scioperi', 'All strikes') },
    { to: '/mappa', label: t('Mappa', 'Map') },
    { to: '/guida', label: t('Guida', 'Guide') },
    { to: '/supporto', label: t('Supporto', 'Help') },
  ];
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <Link to="/" className="brand" aria-label={t('ScioperiFacili, torna al tabellone', 'ScioperiFacili, back to the departures board')}>
          <Wordmark />
        </Link>

        <nav className="tabs" aria-label={t('Sezioni', 'Sections')}>
          {tabs.map((tab) => (
            <NavLink key={tab.to} to={tab.to} end={tab.end} className={({ isActive }) => `tab ${isActive ? 'tab--on' : ''}`}>
              {tab.label}
            </NavLink>
          ))}
        </nav>

        <div className="topbar-actions">
          <LangSwitch />
          <button
            type="button"
            onClick={() => setIsDarkMode(!isDarkMode)}
            className="icon-btn"
            aria-label={isDarkMode ? t('Passa al tema chiaro', 'Switch to light theme') : t('Passa al tema scuro', 'Switch to dark theme')}
          >
            {isDarkMode ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <NavLink
            to="/account"
            className={({ isActive }) => `account-btn ${isActive ? 'account-btn--on' : ''}`}
            title={t('Preferenze e account', 'Preferences and account')}
            aria-label={isLoggedIn ? t(`Account di ${username}`, `${username}'s account`) : t('Preferenze e account', 'Preferences and account')}
          >
            <User size={16} aria-hidden="true" />
            <span>{isLoggedIn ? username : t('Preferenze', 'Preferences')}</span>
          </NavLink>
          {!isLoggedIn && (
            <button type="button" onClick={onLogin} className="btn btn--small">{t('Accedi', 'Sign in')}</button>
          )}
        </div>
      </div>
    </header>
  );
}
