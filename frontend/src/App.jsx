import { useState, useEffect, useCallback } from 'react';
import { Routes, Route, useLocation, useNavigate, useParams } from 'react-router-dom';
import '@fontsource/barlow/400.css';
import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow-condensed/500.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';

import { getStrikes, getMe, saveToken, clearSession, deleteMe } from './services/api';
import { PrefsProvider, usePageTitle } from './lib/prefs';
import { useLang } from './lib/i18n';
import Navbar from './components/Navbar';
import HomePage from './components/HomePage';
import StrikesPage from './components/StrikesPage';
import MapPage from './components/MapPage';
import SupportPage from './components/SupportPage';
import SupportGuidePage from './components/SupportGuidePage';
import StrikeDetailModal from './components/StrikeDetailModal';
import AuthModal from './components/AuthModal';
import Footer from './components/Footer';
import ErrorBoundary from './components/ErrorBoundary';
import StrikePage from './pages/StrikePage';
import AccountPage from './pages/AccountPage';
import NotFoundPage from './pages/NotFoundPage';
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

function Titled({ title, children }) {
  usePageTitle(title);
  return children;
}

/** Scheda aperta sopra la pagina da cui si è cliccato (l'indirizzo diventa /sciopero/:id) */
function StrikeModalRoute({ strikes, onClose, isLoggedIn, onRequestLogin }) {
  const { id } = useParams();
  const location = useLocation();
  const strike = strikes.find((s) => String(s.id_sciopero) === id) || location.state?.strike;
  return <StrikeDetailModal strike={strike} onClose={onClose} isLoggedIn={isLoggedIn} onRequestLogin={onRequestLogin} />;
}

function App() {
  const { t, lang } = useLang();
  const navigate = useNavigate();
  const location = useLocation();
  const background = location.state?.background;

  const [strikes, setStrikes] = useState([]);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [isDarkMode, setIsDarkMode] = useState(initialDarkMode);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [email, setEmail] = useState('');
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isLoginMode, setIsLoginMode] = useState(true);
  const [password, setPassword] = useState('');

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
      window.history.replaceState(window.history.state, document.title, window.location.pathname + window.location.search);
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
        setError(t('Il server dei dati non risponde.', 'The data server is not responding.'));
      })
      .finally(() => setLoading(false));
    // la lingua cambia i testi generati dal server (fasce di garanzia): si ricarica
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]);

  // Primo caricamento e aggiornamento ogni 5 minuti
  useEffect(() => {
    loadStrikes();
    const timer = setInterval(loadStrikes, 5 * 60 * 1000);
    return () => clearInterval(timer);
  }, [loadStrikes]);

  // Cambio pagina: si torna in cima (non quando si apre o chiude una scheda sopra la pagina)
  useEffect(() => {
    if (!background) window.scrollTo({ top: 0 });
  }, [location.pathname, background]);

  /** Navigazione dalle pagine: { region } apre la mappa su una regione, { day } l'elenco su un giorno */
  const goTo = useCallback(
    (tab, opts = {}) => {
      if (tab === 'mappa') navigate(opts.region ? `/mappa/${encodeURIComponent(opts.region)}` : '/mappa');
      else if (tab === 'scioperi') navigate(opts.day ? `/scioperi?giorno=${opts.day}` : '/scioperi');
      else navigate(tab === 'home' ? '/' : `/${tab}`);
    },
    [navigate],
  );

  const openStrike = useCallback(
    (s) => navigate(`/sciopero/${s.id_sciopero}`, { state: { background: location, strike: s } }),
    [navigate, location],
  );

  const closeStrike = useCallback(() => {
    if (background) navigate(-1);
    else navigate('/');
  }, [background, navigate]);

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
    if (!window.confirm(t(
      'Vuoi eliminare il tuo account? Verranno cancellati anche i tuoi voti e le preferenze salvate. Non si può annullare.',
      'Delete your account? Your votes and saved preferences will be deleted too. This cannot be undone.',
    ))) {
      return;
    }
    try {
      await deleteMe();
      handleLogout();
      setIsAuthOpen(false);
      navigate('/');
      alert(t('Account eliminato.', 'Account deleted.'));
    } catch (err) {
      alert(err.message || t("Impossibile eliminare l'account. Riprova più tardi.", 'The account could not be deleted. Try again later.'));
    }
  };

  const requestLogin = () => {
    if (background) navigate(-1);
    setIsAuthOpen(true);
  };

  const pageProps = { strikes, loading, error, onOpen: openStrike };

  return (
    <PrefsProvider isLoggedIn={isLoggedIn}>
      <div className="app">
        <a className="skip-link" href="#contenuto">{t('Vai al contenuto', 'Skip to content')}</a>
        <Navbar
          isDarkMode={isDarkMode}
          setIsDarkMode={setIsDarkMode}
          onLogin={() => setIsAuthOpen(true)}
          isLoggedIn={isLoggedIn}
          email={email}
        />

        <main id="contenuto" className={`main ${(background || location).pathname === '/' ? 'main--wide' : ''}`}>
          {/* se una pagina va in errore resta visibile il resto del sito; cambiando pagina si riparte */}
          <ErrorBoundary key={(background || location).pathname} name="pagina" fallback="message">
          <Routes location={background || location}>
            <Route path="/" element={<Titled title=""><HomePage {...pageProps} goTo={goTo} /></Titled>} />
            <Route path="/scioperi" element={<Titled title={t('Tutti gli scioperi', 'All strikes')}><StrikesPage {...pageProps} /></Titled>} />
            <Route path="/mappa" element={<Titled title={t('Mappa degli scioperi', 'Strike map')}><MapPage {...pageProps} /></Titled>} />
            <Route path="/mappa/:regione" element={<MapPage {...pageProps} />} />
            <Route
              path="/sciopero/:id"
              element={<StrikePage strikes={strikes} isLoggedIn={isLoggedIn} onRequestLogin={requestLogin} />}
            />
            <Route path="/guida" element={<SupportGuidePage />} />
            <Route path="/supporto" element={<SupportPage />} />
            <Route
              path="/account"
              element={
                <AccountPage
                  strikes={strikes}
                  isLoggedIn={isLoggedIn}
                  email={email}
                  onLogin={() => setIsAuthOpen(true)}
                  onLogout={handleLogout}
                  onDeleteAccount={handleDeleteAccount}
                />
              }
            />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
          </ErrorBoundary>

          {background && (
            <Routes>
              <Route
                path="/sciopero/:id"
                element={<StrikeModalRoute strikes={strikes} onClose={closeStrike} isLoggedIn={isLoggedIn} onRequestLogin={requestLogin} />}
              />
            </Routes>
          )}
        </main>

        <Footer updatedAt={updatedAt} />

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
    </PrefsProvider>
  );
}

export default App;
