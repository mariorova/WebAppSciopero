import { useState, useEffect, useCallback } from 'react';
import '@fontsource/barlow/400.css';
import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow-condensed/500.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';

import { getStrikes, getMe, saveToken, clearSession, deleteMe } from './services/api';
import Navbar from './components/Navbar';
import HomePage from './components/HomePage';
import StrikesPage from './components/StrikesPage';
import MapPage from './components/MapPage';
import SupportPage from './components/SupportPage';
import SupportGuidePage from './components/SupportGuidePage';
import StrikeDetailModal from './components/StrikeDetailModal';
import AuthModal from './components/AuthModal';
import Footer from './components/Footer';
import './index.css';

const THEME_KEY = 'scioperifacili_theme';

function initialDarkMode() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved) return saved === 'dark';
  } catch {
    // localStorage non disponibile: si usa il tema del sistema
  }
  return !window.matchMedia || window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function App() {
  const [strikes, setStrikes] = useState([]);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [activeTab, setActiveTab] = useState('home');
  const [mapRegion, setMapRegion] = useState(null);
  const [listDay, setListDay] = useState(null);
  const [selectedStrike, setSelectedStrike] = useState(null);

  const [isDarkMode, setIsDarkMode] = useState(initialDarkMode);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [email, setEmail] = useState('');
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isLoginMode, setIsLoginMode] = useState(true);
  const [password, setPassword] = useState('');

  // Preferenze per le notifiche (campanella)
  const [selectedSectors] = useState(['TPL', 'Ferroviario']);
  const [selectedCities] = useState(['Milano', 'Roma']);

  useEffect(() => {
    try {
      localStorage.setItem(THEME_KEY, isDarkMode ? 'dark' : 'light');
    } catch {
      // ignorato
    }
    document.documentElement.dataset.theme = isDarkMode ? 'dark' : 'light';
  }, [isDarkMode]);

  // Login social (token nel frammento #token=...) e ripristino della sessione
  useEffect(() => {
    const hashParams = new URLSearchParams(window.location.hash.slice(1));
    const oauthToken = hashParams.get('token');
    if (oauthToken) {
      saveToken(oauthToken);
      window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
    }
    getMe()
      .then((user) => {
        if (user) {
          setIsLoggedIn(true);
          setEmail(user.email);
        }
      })
      .catch((err) => console.error('Impossibile verificare la sessione:', err));
  }, []);

  const loadStrikes = useCallback(() => {
    getStrikes()
      .then(({ results, updatedAt: at }) => {
        setStrikes(results);
        setUpdatedAt(at);
        setError(null);
      })
      .catch((err) => {
        console.error('Errore nel recupero degli scioperi:', err);
        setError('Il server dei dati non risponde.');
      })
      .finally(() => setLoading(false));
  }, []);

  // Primo caricamento e aggiornamento ogni 5 minuti
  useEffect(() => {
    loadStrikes();
    const t = setInterval(loadStrikes, 5 * 60 * 1000);
    return () => clearInterval(t);
  }, [loadStrikes]);

  // opts: { region } per la mappa, { day: 'AAAA-MM-GG' } per l'elenco
  const goTo = (tab, opts = {}) => {
    setMapRegion(opts.region || null);
    setListDay(opts.day || null);
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLoginSuccess = (data) => {
    setIsLoggedIn(true);
    if (data && data.email) setEmail(data.email);
  };

  const handleLogout = () => {
    clearSession();
    setIsLoggedIn(false);
    setEmail('');
    setPassword('');
  };

  const handleDeleteAccount = async () => {
    if (!window.confirm('Vuoi eliminare il tuo account? Verranno cancellati anche i tuoi voti. Non si può annullare.')) {
      return;
    }
    try {
      await deleteMe();
      setIsLoggedIn(false);
      setEmail('');
      setPassword('');
      setIsAuthOpen(false);
      alert('Account eliminato.');
    } catch (err) {
      alert(err.message || "Impossibile eliminare l'account. Riprova più tardi.");
    }
  };

  const pageProps = { strikes, loading, error, onOpen: setSelectedStrike };

  return (
    <div className="app">
      <a className="skip-link" href="#contenuto">Vai al contenuto</a>
      <Navbar
        activeTab={activeTab}
        setActiveTab={(t) => goTo(t)}
        isDarkMode={isDarkMode}
        setIsDarkMode={setIsDarkMode}
        setIsAuthOpen={setIsAuthOpen}
        isLoggedIn={isLoggedIn}
        email={email}
        strikes={strikes}
        selectedSectors={selectedSectors}
        selectedCities={selectedCities}
      />

      <main id="contenuto" className={`main ${activeTab === 'home' ? 'main--wide' : ''}`}>
        {activeTab === 'home' && <HomePage {...pageProps} goTo={goTo} />}
        {activeTab === 'scioperi' && <StrikesPage key={listDay || 'tutti'} {...pageProps} initialDay={listDay} />}
        {activeTab === 'mappa' && <MapPage key={mapRegion || 'italia'} {...pageProps} initialRegion={mapRegion} />}
        {activeTab === 'guide' && <div className="page legacy-page"><SupportGuidePage /></div>}
        {activeTab === 'supporto' && <div className="page legacy-page"><SupportPage /></div>}
      </main>

      <Footer updatedAt={updatedAt} />

      <StrikeDetailModal
        strike={selectedStrike}
        isOpen={!!selectedStrike}
        onClose={() => setSelectedStrike(null)}
        isLoggedIn={isLoggedIn}
        onRequestLogin={() => {
          setSelectedStrike(null);
          setIsAuthOpen(true);
        }}
      />

      <AuthModal
        isAuthOpen={isAuthOpen}
        setIsAuthOpen={setIsAuthOpen}
        isLoginMode={isLoginMode}
        setIsLoginMode={setIsLoginMode}
        email={email}
        password={password}
        setPassword={setPassword}
        onLoginSuccess={handleLoginSuccess}
        isLoggedIn={isLoggedIn}
        handleLogout={handleLogout}
        handleDeleteAccount={handleDeleteAccount}
      />
    </div>
  );
}

export default App;
