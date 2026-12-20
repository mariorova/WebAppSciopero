import { tr } from './i18n';

// Meteo da Open-Meteo (https://open-meteo.com): gratuito, senza chiave, chiamato dal browser.

export const CITIES = [
  { name: 'Roma', region: 'Lazio', lat: 41.9028, lon: 12.4964 },
  { name: 'Milano', region: 'Lombardia', lat: 45.4642, lon: 9.19 },
  { name: 'Napoli', region: 'Campania', lat: 40.8518, lon: 14.2681 },
  { name: 'Torino', region: 'Piemonte', lat: 45.0703, lon: 7.6869 },
  { name: 'Firenze', region: 'Toscana', lat: 43.7696, lon: 11.2558 },
  { name: 'Bologna', region: 'Emilia-Romagna', lat: 44.4949, lon: 11.3426 },
  { name: 'Venezia', region: 'Veneto', lat: 45.4408, lon: 12.3155 },
  { name: 'Genova', region: 'Liguria', lat: 44.4056, lon: 8.9463 },
  { name: 'Bari', region: 'Puglia', lat: 41.1171, lon: 16.8719 },
  { name: 'Palermo', region: 'Sicilia', lat: 38.1157, lon: 13.3615 },
  { name: 'Cagliari', region: 'Sardegna', lat: 39.2238, lon: 9.1217 },
];

// Codici meteo WMO -> descrizione e tipo di icona
const CODES = [
  [[0], ['Sereno', 'Clear'], 'sun'],
  [[1], ['Poco nuvoloso', 'Mostly clear'], 'sun-cloud'],
  [[2], ['Parzialmente nuvoloso', 'Partly cloudy'], 'sun-cloud'],
  [[3], ['Coperto', 'Overcast'], 'cloud'],
  [[45, 48], ['Nebbia', 'Fog'], 'fog'],
  [[51, 53, 55, 56, 57], ['Pioviggine', 'Drizzle'], 'drizzle'],
  [[61, 63, 66, 80, 81], ['Pioggia', 'Rain'], 'rain'],
  [[65, 67, 82], ['Pioggia forte', 'Heavy rain'], 'rain'],
  [[71, 73, 75, 77, 85, 86], ['Neve', 'Snow'], 'snow'],
  [[95, 96, 99], ['Temporale', 'Thunderstorm'], 'storm'],
];

export function describe(code) {
  const hit = CODES.find(([codes]) => codes.includes(code));
  return hit ? { label: tr(hit[1][0], hit[1][1]), icon: hit[2] } : { label: tr('Variabile', 'Changeable'), icon: 'cloud' };
}

const cache = new Map();

export async function getForecast(lat, lon) {
  const key = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 15 * 60 * 1000) return hit.data;

  const params = new URLSearchParams({
    latitude: lat.toFixed(3),
    longitude: lon.toFixed(3),
    current: 'temperature_2m,apparent_temperature,weather_code,wind_speed_10m,precipitation',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max',
    timezone: 'Europe/Rome',
    forecast_days: '7',
  });
  const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`);
  if (!res.ok) throw new Error(tr(`Meteo non disponibile (HTTP ${res.status})`, `Weather unavailable (HTTP ${res.status})`));
  const data = await res.json();
  cache.set(key, { at: Date.now(), data });
  return data;
}
