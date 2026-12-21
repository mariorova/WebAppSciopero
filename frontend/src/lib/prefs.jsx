// Preferenze "Per me": luoghi (regioni o città) e mezzi. Restano nel browser e, per chi ha
// un account, vengono salvate anche sul server così valgono su tutti i dispositivi.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getPreferences, savePreferences, getToken } from '../services/api';
import { regionOf, isNational } from './strikes';
import { tr, useLang } from './i18n';

const STORAGE_KEY = 'scioperifacili_prefs';
const EMPTY = { luoghi: [], mezzi: [], tragitti: [] };

// Senza una scelta esplicita contano i mezzi per passeggeri (niente merci e autostrade)
export const PASSENGER_SECTORS = ['TPL', 'Ferroviario', 'Aereo', 'Marittimo', 'Sciopero Generale', 'Plurisettoriale', 'Taxi / NCC'];
const BROAD = ['Sciopero Generale', 'Plurisettoriale'];

function load() {
  try {
    const v = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!v || !Array.isArray(v.luoghi) || !Array.isArray(v.mezzi)) return EMPTY;
    return { ...v, tragitti: Array.isArray(v.tragitti) ? v.tragitti : [] };
  } catch {
    return EMPTY;
  }
}

/** Stessa regola del calendario sul server (routers/calendar.py). */
export function isForMe(strike, prefs) {
  const modes = prefs.mezzi.length ? prefs.mezzi : PASSENGER_SECTORS;
  if (!modes.includes(strike.settore) && !(prefs.mezzi.length && BROAD.includes(strike.settore))) return false;
  if (!prefs.luoghi.length || isNational(strike)) return true;
  const region = regionOf(strike);
  const places = [strike.citta, strike.provincia].filter(Boolean).map((p) => p.toLowerCase());
  return prefs.luoghi.some((p) => p === region || regionOf({ citta: p }) === region || places.includes(p.toLowerCase()));
}

/** Solo mezzi per passeggeri: per i conteggi "nella tua zona" */
export const isPassenger = (strike) => PASSENGER_SECTORS.includes(strike.settore);

const PrefsContext = createContext(null);

export function PrefsProvider({ isLoggedIn, children }) {
  const [prefs, setPrefs] = useState(load);
  const { lang, setLang } = useLang();

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // ignorato
    }
  }, [prefs]);

  // Al login: se l'account ha già preferenze le usa, altrimenti salva quelle del browser
  useEffect(() => {
    if (!isLoggedIn || !getToken()) return;
    getPreferences()
      .then((server) => {
        const serverTrips = server.tragitti || [];
        const hasServer = server.luoghi.length || server.mezzi.length || serverTrips.length;
        // l'account vince; i tragitti del browser si aggiungono se l'account non ne ha
        if (hasServer) {
          setPrefs({ luoghi: server.luoghi, mezzi: server.mezzi, tragitti: serverTrips.length ? serverTrips : prefs.tragitti });
          if (!serverTrips.length && prefs.tragitti.length) {
            savePreferences({ luoghi: server.luoghi, mezzi: server.mezzi, tragitti: prefs.tragitti, lingua: lang }).catch(() => {});
          }
        } else if (prefs.luoghi.length || prefs.mezzi.length || prefs.tragitti.length) {
          savePreferences({ ...prefs, lingua: lang }).catch(() => {});
        }
        // la lingua scelta sull'account vale su tutti i dispositivi
        if (server.lingua) setLang(server.lingua);
        else savePreferences({ ...prefs, lingua: lang }).catch(() => {});
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoggedIn]);

  // Cambio di lingua con l'account aperto: si salva sull'account
  useEffect(() => {
    if (isLoggedIn && getToken()) savePreferences({ ...prefs, lingua: lang }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]);

  const update = useCallback(
    (next) => {
      setPrefs(next);
      if (isLoggedIn && getToken()) savePreferences({ ...next, lingua: lang }).catch(() => {});
    },
    [isLoggedIn, lang],
  );

  const value = useMemo(
    () => ({ prefs, setPrefs: update, hasPrefs: prefs.luoghi.length > 0 || prefs.mezzi.length > 0 }),
    [prefs, update],
  );
  return <PrefsContext.Provider value={value}>{children}</PrefsContext.Provider>;
}

export function usePrefs() {
  return useContext(PrefsContext);
}

/** Titolo della scheda del browser per ogni pagina */
export function usePageTitle(title) {
  const { lang } = useLang();
  useEffect(() => {
    document.title = title ? `${title} · ScioperiFacili` : tr('ScioperiFacili · Scioperi dei trasporti in Italia', 'ScioperiFacili · Transport strikes in Italy');
  }, [title, lang]);
}
