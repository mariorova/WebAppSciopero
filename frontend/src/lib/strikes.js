// Funzioni di supporto per date, luoghi e stati degli scioperi.

const MESI = ['GEN', 'FEB', 'MAR', 'APR', 'MAG', 'GIU', 'LUG', 'AGO', 'SET', 'OTT', 'NOV', 'DIC'];
const GIORNI = ['DOM', 'LUN', 'MAR', 'MER', 'GIO', 'VEN', 'SAB'];
const GIORNI_LUNGHI = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
const MESI_LUNGHI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];

// Settori come arrivano dall'API -> etichetta breve per il tabellone
export const SECTORS = [
  { value: 'TPL', label: 'Bus, tram e metro', board: 'TPL' },
  { value: 'Ferroviario', label: 'Treni', board: 'TRENI' },
  { value: 'Aereo', label: 'Aerei', board: 'AEREI' },
  { value: 'Marittimo', label: 'Traghetti', board: 'NAVI' },
  { value: 'Sciopero Generale', label: 'Sciopero generale', board: 'GENERALE' },
  { value: 'Plurisettoriale', label: 'Più settori', board: 'MULTI' },
  { value: 'Taxi / NCC', label: 'Taxi e NCC', board: 'TAXI' },
  { value: 'Strade', label: 'Strade', board: 'STRADE' },
  { value: 'Merci', label: 'Merci', board: 'MERCI' },
];

export function sectorBoardLabel(sector) {
  const found = SECTORS.find((s) => s.value.toLowerCase() === (sector || '').toLowerCase());
  return found ? found.board : (sector || 'TRASPORTI').toUpperCase().slice(0, 8);
}

export function sectorLabel(sector) {
  const found = SECTORS.find((s) => s.value.toLowerCase() === (sector || '').toLowerCase());
  return found ? found.label : sector;
}

// Città principali -> regione, per le fonti che non indicano la regione
const CITY_REGION = {
  milano: 'Lombardia', roma: 'Lazio', napoli: 'Campania', torino: 'Piemonte', bologna: 'Emilia-Romagna',
  firenze: 'Toscana', pisa: 'Toscana', bari: 'Puglia', venezia: 'Veneto', verona: 'Veneto', padova: 'Veneto',
  genova: 'Liguria', palermo: 'Sicilia', catania: 'Sicilia', 'reggio emilia': 'Emilia-Romagna',
  rimini: 'Emilia-Romagna', cagliari: 'Sardegna', trieste: 'Friuli-Venezia Giulia', trento: 'Trentino-Alto Adige',
  bolzano: 'Trentino-Alto Adige', perugia: 'Umbria', ancona: 'Marche', pescara: 'Abruzzo', potenza: 'Basilicata',
  'reggio calabria': 'Calabria', campobasso: 'Molise', aosta: "Valle d'Aosta", volla: 'Campania',
};

export const REGIONS = [
  'Abruzzo', 'Basilicata', 'Calabria', 'Campania', 'Emilia-Romagna', 'Friuli-Venezia Giulia', 'Lazio', 'Liguria',
  'Lombardia', 'Marche', 'Molise', 'Piemonte', 'Puglia', 'Sardegna', 'Sicilia', 'Toscana', 'Trentino-Alto Adige',
  'Umbria', "Valle d'Aosta", 'Veneto',
];

export function regionOf(strike) {
  if (strike.regione) return strike.regione;
  const city = (strike.citta || '').split('/')[0].trim();
  if (REGIONS.includes(city)) return city;
  return CITY_REGION[city.toLowerCase()] || null;
}

export function isNational(strike) {
  return !regionOf(strike);
}

export function placeLabel(strike) {
  return (strike.citta || 'Nazionale').toUpperCase();
}

// ----- Date e orari -----

const pad = (n) => String(n).padStart(2, '0');

export function startOfDay(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function daysFromToday(date, now = new Date()) {
  return Math.round((startOfDay(date) - startOfDay(now)) / 86400000);
}

export function boardDate(iso) {
  const d = new Date(iso);
  return `${pad(d.getDate())} ${MESI[d.getMonth()]}`;
}

export function boardWeekday(iso) {
  return GIORNI[new Date(iso).getDay()];
}

export function longDate(iso) {
  const d = new Date(iso);
  return `${GIORNI_LUNGHI[d.getDay()]} ${d.getDate()} ${MESI_LUNGHI[d.getMonth()]} ${d.getFullYear()}`;
}

export function clock(d) {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Fascia oraria leggibile: "11:00–15:00", "dalle 21:00 del 19/1", oppure "Tutto il giorno". */
export function timeWindow(strike) {
  const s = new Date(strike.data_inizio);
  const e = new Date(strike.data_fine);
  const multiDay = startOfDay(s).getTime() !== startOfDay(e).getTime();
  if (!strike.orario_definito) {
    if (multiDay) return `${s.getDate()}/${s.getMonth() + 1}–${e.getDate()}/${e.getMonth() + 1}`;
    return 'Tutto il giorno';
  }
  if (multiDay) return `${clock(s)} ${s.getDate()}/${s.getMonth() + 1} – ${clock(e)} ${e.getDate()}/${e.getMonth() + 1}`;
  return `${clock(s)}–${clock(e)}`;
}

/** Stato da mostrare nella colonna "Stato" del tabellone. */
export function boardStatus(strike, now = new Date()) {
  if (strike.revocato) return { text: 'REVOCATO', tone: 'revoked' };
  if (strike.stato === 'in_corso') return { text: 'IN CORSO', tone: 'live' };
  const days = daysFromToday(strike.data_inizio, now);
  if (days <= 0) return { text: 'OGGI', tone: 'soon' };
  if (days === 1) return { text: 'DOMANI', tone: 'soon' };
  if (days < 7) return { text: `TRA ${days} GIORNI`, tone: 'week' };
  return { text: 'IN PROGRAMMA', tone: 'later' };
}

/**
 * Tregua natalizia: per legge dal 17 dicembre (bus, tram, metro, taxi) o 18 dicembre
 * (treni, aerei, strade) al 7 gennaio non si possono fare scioperi nei trasporti passeggeri.
 */
export function christmasTruce(now = new Date()) {
  const m = now.getMonth();
  const d = now.getDate();
  const inTruce = (m === 11 && d >= 17) || (m === 0 && d <= 7);
  if (!inTruce) return null;
  const endYear = m === 11 ? now.getFullYear() + 1 : now.getFullYear();
  return { end: new Date(endYear, 0, 7, 23, 59) };
}

/** File .ics per aggiungere lo sciopero al calendario del telefono. */
export function icsFor(strike) {
  const fmt = (iso) => {
    const d = new Date(iso);
    return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
  };
  const esc = (t) => String(t || '').replace(/[\\,;]/g, (c) => `\\${c}`).replace(/\n/g, '\\n');
  const title = `Sciopero ${sectorLabel(strike.settore)} – ${strike.citta}`;
  const body = [strike.azienda, strike.modalita, strike.sindacati && `Sindacati: ${strike.sindacati}`, `Fonte: ${strike.fonte_nome}`]
    .filter(Boolean).join('\n');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ScioperiFacili//IT', 'BEGIN:VEVENT',
    `UID:sciopero-${strike.id_sciopero}@scioperifacili`,
    `DTSTAMP:${fmt(new Date().toISOString())}`,
    `DTSTART:${fmt(strike.data_inizio)}`, `DTEND:${fmt(strike.data_fine)}`,
    `SUMMARY:${esc(title)}`, `DESCRIPTION:${esc(body)}`,
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
}

export function downloadIcs(strike) {
  const blob = new Blob([icsFor(strike)], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `sciopero-${strike.id_sciopero}.ics`;
  a.click();
  URL.revokeObjectURL(url);
}

/** Scioperi che si faranno davvero: i revocati restano sul tabellone ma non contano. */
export function activeOnly(strikes) {
  return strikes.filter((s) => !s.revocato);
}

/** "oggi alle 8:40", "ieri alle 19:05", "5 gen" per l'ora di pubblicazione di un avviso. */
export function publishedLabel(iso, now = new Date()) {
  if (!iso) return '';
  const d = new Date(iso);
  const hasTime = d.getHours() !== 0 || d.getMinutes() !== 0;
  const days = Math.round((startOfDay(now) - startOfDay(d)) / 86400000);
  const at = hasTime ? ` alle ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}` : '';
  if (days === 0) return `oggi${at}`;
  if (days === 1) return `ieri${at}`;
  return `${d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })}${at}`;
}
