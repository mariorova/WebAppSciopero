import { Sun, Moon, User } from 'lucide-react';
import NotificationDropdown from './NotificationDropdown';

const TABS = [
  { id: 'home', label: 'Tabellone' },
  { id: 'scioperi', label: 'Tutti gli scioperi' },
  { id: 'mappa', label: 'Mappa' },
  { id: 'guide', label: 'Guida' },
  { id: 'supporto', label: 'Supporto' },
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

export default function Navbar({
  activeTab, setActiveTab, isDarkMode, setIsDarkMode, setIsAuthOpen,
  isLoggedIn, email, strikes, selectedSectors, selectedCities,
}) {
  const username = email ? email.split('@')[0] : '';

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <button type="button" className="brand" onClick={() => setActiveTab('home')} aria-label="ScioperiFacili, torna al tabellone">
          <Wordmark />
        </button>

        <nav className="tabs" aria-label="Sezioni">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`tab ${activeTab === t.id ? 'tab--on' : ''}`}
              aria-current={activeTab === t.id ? 'page' : undefined}
              onClick={() => setActiveTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </nav>

        <div className="topbar-actions">
          {isLoggedIn && (
            <NotificationDropdown strikes={strikes} selectedSectors={selectedSectors} selectedCities={selectedCities} />
          )}
          <button
            type="button"
            onClick={() => setIsDarkMode(!isDarkMode)}
            className="icon-btn"
            aria-label={isDarkMode ? 'Passa al tema chiaro' : 'Passa al tema scuro'}
          >
            {isDarkMode ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          {isLoggedIn ? (
            <button type="button" onClick={() => setIsAuthOpen(true)} className="account-btn" title="Gestisci account">
              <User size={16} aria-hidden="true" />
              <span>{username}</span>
            </button>
          ) : (
            <button type="button" onClick={() => setIsAuthOpen(true)} className="btn btn--small">
              Accedi
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
