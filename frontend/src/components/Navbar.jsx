import { NavLink, Link } from 'react-router-dom';
import { Sun, Moon, User } from 'lucide-react';

const TABS = [
  { to: '/', label: 'Tabellone', end: true },
  { to: '/scioperi', label: 'Tutti gli scioperi' },
  { to: '/mappa', label: 'Mappa' },
  { to: '/guida', label: 'Guida' },
  { to: '/supporto', label: 'Supporto' },
];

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

export default function Navbar({ isDarkMode, setIsDarkMode, onLogin, isLoggedIn, email }) {
  const username = email ? email.split('@')[0] : '';
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <Link to="/" className="brand" aria-label="ScioperiFacili, torna al tabellone">
          <Wordmark />
        </Link>

        <nav className="tabs" aria-label="Sezioni">
          {TABS.map((t) => (
            <NavLink key={t.to} to={t.to} end={t.end} className={({ isActive }) => `tab ${isActive ? 'tab--on' : ''}`}>
              {t.label}
            </NavLink>
          ))}
        </nav>

        <div className="topbar-actions">
          <button
            type="button"
            onClick={() => setIsDarkMode(!isDarkMode)}
            className="icon-btn"
            aria-label={isDarkMode ? 'Passa al tema chiaro' : 'Passa al tema scuro'}
          >
            {isDarkMode ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <NavLink to="/account" className={({ isActive }) => `account-btn ${isActive ? 'account-btn--on' : ''}`} title="Preferenze e account" aria-label={isLoggedIn ? `Account di ${username}` : 'Preferenze e account'}>
            <User size={16} aria-hidden="true" />
            <span>{isLoggedIn ? username : 'Preferenze'}</span>
          </NavLink>
          {!isLoggedIn && (
            <button type="button" onClick={onLogin} className="btn btn--small">Accedi</button>
          )}
        </div>
      </div>
    </header>
  );
}
