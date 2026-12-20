// Lingua del sito: italiano o inglese.
//
// Ogni testo è scritto con la sua traduzione accanto:  t('Tutti gli scioperi', 'All strikes').
// Con due lingue è più leggibile di un dizionario di chiavi e non si dimentica mai una traduzione.
//
// Come si sceglie la lingua alla prima visita:
//   1. ?lang=en o ?lang=it nell'indirizzo (link condivisi)
//   2. la scelta salvata in questo browser
//   3. la lingua del browser: italiano se è italiano, altrimenti inglese
// Chi ha un account ritrova la sua scelta su tutti i dispositivi (vedi PrefsProvider).
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export const LANGS = ['it', 'en'];
const STORAGE_KEY = 'sf-lang';

let current = 'it';

/** Lingua attuale, per le funzioni fuori dai componenti (date, etichette del tabellone). */
export function getLang() {
  return current;
}

/** Traduzione fuori dai componenti: tr('Oggi', 'Today'). */
export function tr(it, en) {
  return current === 'en' ? en : it;
}

/** Locale per date e numeri */
export function locale() {
  return current === 'en' ? 'en-GB' : 'it-IT';
}

function initialLang() {
  try {
    const fromUrl = new URLSearchParams(window.location.search).get('lang');
    if (LANGS.includes(fromUrl)) return fromUrl;
    const saved = localStorage.getItem(STORAGE_KEY);
    if (LANGS.includes(saved)) return saved;
  } catch {
    // browser senza localStorage: si usa la lingua del browser
  }
  const browser = (navigator.languages?.[0] || navigator.language || 'it').toLowerCase();
  return browser.startsWith('it') ? 'it' : 'en';
}

const LangContext = createContext({ lang: 'it', setLang: () => {}, t: (it) => it });

export function LangProvider({ children }) {
  const [lang, setLangState] = useState(() => {
    current = initialLang();
    return current;
  });

  // la lingua va impostata prima che i figli si disegnino (le funzioni di lib/ la leggono):
  // è voluto, il valore dipende solo dallo stato di questo componente
  // eslint-disable-next-line react/globals
  current = lang;

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((next) => {
    if (!LANGS.includes(next)) return;
    current = next;
    setLangState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // nessun problema: la scelta vale per questa visita
    }
  }, []);

  // un link con ?lang=… vale anche come scelta da ricordare
  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get('lang');
    if (!LANGS.includes(fromUrl)) return;
    try {
      localStorage.setItem(STORAGE_KEY, fromUrl);
    } catch {
      // nessun problema
    }
  }, []);

  const value = useMemo(() => ({ lang, setLang, t: (it, en) => (lang === 'en' ? en : it) }), [lang, setLang]);
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export function useLang() {
  return useContext(LangContext);
}
