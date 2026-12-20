// Funzioni di supporto per date, luoghi e stati degli scioperi.
import { getLang, locale, tr } from './i18n';

const MONTHS = {
  it: ['GEN', 'FEB', 'MAR', 'APR', 'MAG', 'GIU', 'LUG', 'AGO', 'SET', 'OTT', 'NOV', 'DIC'],
  en: ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'],
};
const DAYS = {
  it: ['DOM', 'LUN', 'MAR', 'MER', 'GIO', 'VEN', 'SAB'],
  en: ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'],
};

// Settori come arrivano dall'API (in italiano) -> etichette nelle due lingue
const SECTOR_LIST = [
  { value: 'TPL', it: ['Bus, tram e metro', 'TPL'], en: ['Bus, tram and metro', 'CITY'] },
  { value: 'Ferroviario', it: ['Treni', 'TRENI'], en: ['Trains', 'TRAINS'] },
  { value: 'Aereo', it: ['Aerei', 'AEREI'], en: ['Flights', 'FLIGHTS'] },
  { value: 'Marittimo', it: ['Traghetti', 'NAVI'], en: ['Ferries', 'FERRIES'] },
  { value: 'Sciopero Generale', it: ['Sciopero generale', 'GENERALE'], en: ['General strike', 'GENERAL'] },
  { value: 'Plurisettoriale', it: ['Più settori', 'MULTI'], en: ['Several sectors', 'MULTI'] },
  { value: 'Taxi / NCC', it: ['Taxi e NCC', 'TAXI'], en: ['Taxis and private hire', 'TAXI'] },
  { value: 'Strade', it: ['Strade', 'STRADE'], en: ['Roads', 'ROADS'] },
  { value: 'Merci', it: ['Merci', 'MERCI'], en: ['Freight', 'FREIGHT'] },
];

/** Settori con le etichette nella lingua attuale: [{ value, label, board }] */
export function sectors() {
  const lang = getLang();
  return SECTOR_LIST.map((s) => ({ value: s.value, label: s[lang][0], board: s[lang][1] }));
}
// Compatibilità: SECTORS resta disponibile per chi usa solo i valori
export const SECTORS = SECTOR_LIST.map((s) => ({ value: s.value, label: s.it[0], board: s.it[1] }));

function findSector(sector) {
  return SECTOR_LIST.find((s) => s.value.toLowerCase() === (sector || '').toLowerCase());
}

export function sectorBoardLabel(sector) {
  const found = findSector(sector);
  return found ? found[getLang()][1] : (sector || tr('TRASPORTI', 'TRANSPORT')).toUpperCase().slice(0, 8);
}

export function sectorLabel(sector) {
  const found = findSector(sector);
  return found ? found[getLang()][0] : sector;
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

/** Luogo come sul tabellone. I nomi delle città restano in italiano, come sui cartelli delle stazioni. */
export function placeLabel(strike) {
  const place = strike.citta || 'Nazionale';
  if (place === 'Nazionale') return tr('NAZIONALE', 'NATIONWIDE');
  return place.toUpperCase();
}

/** Luogo per le frasi: "Roma", oppure "tutta Italia" / "all of Italy" */
export function placeName(place) {
  if (!place || place === 'Nazionale') return tr('Nazionale', 'Nationwide');
  return place;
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
  return `${pad(d.getDate())} ${MONTHS[getLang()][d.getMonth()]}`;
}

export function boardWeekday(iso) {
  return DAYS[getLang()][new Date(iso).getDay()];
}

/** "lunedì 1 febbraio 2027" / "Monday 1 February 2027" */
export function longDate(iso) {
  return new Date(iso).toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

/** Data senza anno: "lunedì 1 febbraio" / "Monday 1 February" */
export function dayDate(iso) {
  return new Date(iso).toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' });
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
    return tr('Tutto il giorno', 'All day');
  }
  if (multiDay) return `${clock(s)} ${s.getDate()}/${s.getMonth() + 1} – ${clock(e)} ${e.getDate()}/${e.getMonth() + 1}`;
  return `${clock(s)}–${clock(e)}`;
}

/** Stato da mostrare nella colonna "Stato" del tabellone. */
export function boardStatus(strike, now = new Date()) {
  if (strike.revocato) return { text: tr('REVOCATO', 'CANCELLED'), tone: 'revoked' };
  if (strike.stato === 'in_corso') return { text: tr('IN CORSO', 'ON STRIKE NOW'), tone: 'live' };
  const days = daysFromToday(strike.data_inizio, now);
  if (days <= 0) return { text: tr('OGGI', 'TODAY'), tone: 'soon' };
  if (days === 1) return { text: tr('DOMANI', 'TOMORROW'), tone: 'soon' };
  if (days < 7) return { text: tr(`TRA ${days} GIORNI`, `IN ${days} DAYS`), tone: 'week' };
  return { text: tr('IN PROGRAMMA', 'SCHEDULED'), tone: 'later' };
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
  const title = tr(`Sciopero ${sectorLabel(strike.settore)} – ${placeName(strike.citta)}`, `Strike: ${sectorLabel(strike.settore)} – ${placeName(strike.citta)}`);
  const body = [strike.azienda, strike.modalita, strike.sindacati && `${tr('Sindacati', 'Unions')}: ${strike.sindacati}`, `${tr('Fonte', 'Source')}: ${strike.fonte_nome}`]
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
  const hm = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  const at = hasTime ? tr(` alle ${hm}`, ` at ${hm}`) : '';
  if (days === 0) return `${tr('oggi', 'today')}${at}`;
  if (days === 1) return `${tr('ieri', 'yesterday')}${at}`;
  return `${d.toLocaleDateString(locale(), { day: 'numeric', month: 'short' })}${at}`;
}
