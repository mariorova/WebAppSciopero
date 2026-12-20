import { useEffect, useMemo, useState } from 'react';
import { Sun, CloudSun, Cloud, CloudFog, CloudDrizzle, CloudRain, CloudSnow, CloudLightning, Wind, Umbrella, MapPin } from 'lucide-react';
import { CITIES, describe, getForecast } from '../lib/weather';
import { regionOf, isNational, startOfDay } from '../lib/strikes';

const ICONS = { sun: Sun, 'sun-cloud': CloudSun, cloud: Cloud, fog: CloudFog, drizzle: CloudDrizzle, rain: CloudRain, snow: CloudSnow, storm: CloudLightning };
const GIORNI = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'];

function WeatherIcon({ code, size = 22 }) {
  const Icon = ICONS[describe(code).icon] || Cloud;
  return <Icon size={size} strokeWidth={1.8} aria-hidden="true" />;
}

/** Scioperi che toccano la località in un certo giorno */
function strikesOn(strikes, place, dayIso) {
  const day = new Date(`${dayIso}T12:00:00`).getTime();
  return strikes.filter((s) => {
    const within = startOfDay(s.data_inizio).getTime() <= day && day <= startOfDay(s.data_fine).getTime() + 86399999;
    if (!within) return false;
    return isNational(s) || (place.region && regionOf(s) === place.region);
  });
}

/** Un consiglio breve che unisce meteo e scioperi */
function advice(daily, strikeDays) {
  const rainy = (i) => daily.precipitation_probability_max[i] >= 60;
  const both = strikeDays.findIndex((n, i) => n > 0 && rainy(i));
  const name = (i) => (i === 0 ? 'oggi' : i === 1 ? 'domani' : new Date(`${daily.time[i]}T12:00:00`).toLocaleDateString('it-IT', { weekday: 'long' }));
  if (both >= 0) return `Attenzione ${name(both)}: sciopero e pioggia probabile. Parti con anticipo e controlla le fasce garantite.`;
  const strike = strikeDays.findIndex((n) => n > 0);
  if (strike >= 0) return `${name(strike).replace(/^./, (c) => c.toUpperCase())} c’è uno sciopero che riguarda questa zona: verifica il tuo mezzo prima di partire.`;
  if (rainy(0)) return 'Oggi pioggia probabile: i mezzi sono più affollati, considera qualche minuto in più.';
  if (daily.wind_speed_10m_max[0] >= 50) return 'Oggi vento forte: possibili rallentamenti su traghetti e linee esposte.';
  return 'Nessuno sciopero in vista nei prossimi 7 giorni per questa zona.';
}

export default function WeatherSection({ strikes, position }) {
  const myPlace = position
    ? { key: 'me', name: position.luogo?.citta || 'La tua posizione', region: position.luogo?.regione, lat: position.lat, lon: position.lon }
    : null;
  // la città dell'utente compare una volta sola, come "la mia posizione"
  const places = useMemo(() => [
    ...(myPlace ? [myPlace] : []),
    ...CITIES.filter((c) => !myPlace || c.name.toLowerCase() !== (myPlace.name || '').toLowerCase()).map((c) => ({ ...c, key: c.name })),
  ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [position]);

  const [selected, setSelected] = useState(myPlace ? 'me' : 'Roma');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  // quando arriva la posizione dell'utente, il meteo passa a lì
  useEffect(() => {
    if (position) setSelected('me');
  }, [position]);

  const place = places.find((p) => p.key === selected) || places[0];

  useEffect(() => {
    let alive = true;
    setError('');
    getForecast(place.lat, place.lon)
      .then((d) => alive && setData(d))
      .catch(() => alive && setError('Il meteo non è disponibile in questo momento. Riprova tra qualche minuto.'));
    return () => {
      alive = false;
    };
  }, [place.lat, place.lon]);

  const daily = data?.daily;
  const strikeDays = daily ? daily.time.map((t) => strikesOn(strikes, place, t).length) : [];
  const now = data?.current;

  return (
    <section className="weather" aria-labelledby="weather-title">
      <div className="weather-head">
        <div>
          <h2 id="weather-title">Meteo per chi viaggia</h2>
          <p>Le previsioni dei prossimi 7 giorni, con i giorni di sciopero segnati.</p>
        </div>
        <div className="weather-places" role="group" aria-label="Scegli la località">
          {places.map((p) => (
            <button
              key={p.key}
              type="button"
              className={`chip ${p.key === selected ? 'chip--on' : ''}`}
              aria-pressed={p.key === selected}
              onClick={() => setSelected(p.key)}
            >
              {p.key === 'me' && <MapPin size={14} aria-hidden="true" />} {p.name}
            </button>
          ))}
        </div>
      </div>

      {error && <p className="nearby-warning" role="alert">{error}</p>}

      {now && daily && (
        <div className="weather-body">
          <div className="weather-now">
            <span className="weather-now-icon"><WeatherIcon code={now.weather_code} size={54} /></span>
            <div>
              <p className="weather-temp">{Math.round(now.temperature_2m)}°</p>
              <p className="weather-desc">{describe(now.weather_code).label} a {place.name}</p>
              <p className="weather-meta">
                <span>Percepita {Math.round(now.apparent_temperature)}°</span>
                <span><Wind size={14} aria-hidden="true" /> {Math.round(now.wind_speed_10m)} km/h</span>
                <span><Umbrella size={14} aria-hidden="true" /> {daily.precipitation_probability_max[0]}%</span>
              </p>
            </div>
            <p className="weather-advice">{advice(daily, strikeDays)}</p>
          </div>

          <ol className="weather-days">
            {daily.time.map((t, i) => {
              const d = new Date(`${t}T12:00:00`);
              const strike = strikeDays[i] > 0;
              return (
                <li key={t} className={strike ? 'weather-day weather-day--strike' : 'weather-day'}>
                  <span className="weather-day-name">{i === 0 ? 'oggi' : GIORNI[d.getDay()]} {d.getDate()}</span>
                  <WeatherIcon code={daily.weather_code[i]} />
                  <span className="weather-day-temp">
                    <strong>{Math.round(daily.temperature_2m_max[i])}°</strong> {Math.round(daily.temperature_2m_min[i])}°
                  </span>
                  <span className="weather-rain" aria-label={`Pioggia ${daily.precipitation_probability_max[i]}%`}>
                    <i style={{ '--p': `${daily.precipitation_probability_max[i]}%` }} />
                    {daily.precipitation_probability_max[i]}%
                  </span>
                  {strike && <span className="weather-strike">{strikeDays[i] === 1 ? 'sciopero' : `${strikeDays[i]} scioperi`}</span>}
                </li>
              );
            })}
          </ol>
        </div>
      )}
      <p className="fine-print">Previsioni di Open-Meteo.</p>
    </section>
  );
}
