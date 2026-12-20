import { useEffect, useMemo, useState } from 'react';
import { Sun, CloudSun, Cloud, CloudFog, CloudDrizzle, CloudRain, CloudSnow, CloudLightning, Wind, Umbrella, MapPin } from 'lucide-react';
import { CITIES, describe, getForecast } from '../lib/weather';
import { regionOf, isNational, startOfDay } from '../lib/strikes';
import { locale, tr, useLang } from '../lib/i18n';

const ICONS = { sun: Sun, 'sun-cloud': CloudSun, cloud: Cloud, fog: CloudFog, drizzle: CloudDrizzle, rain: CloudRain, snow: CloudSnow, storm: CloudLightning };
const shortDay = (d) => d.toLocaleDateString(locale(), { weekday: 'short' }).replace('.', '');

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
  const name = (i) => (i === 0 ? tr('oggi', 'today') : i === 1 ? tr('domani', 'tomorrow')
    : tr('', 'on ') + new Date(`${daily.time[i]}T12:00:00`).toLocaleDateString(locale(), { weekday: 'long' }));
  const cap = (text) => text.replace(/^./, (c) => c.toUpperCase());
  if (both >= 0) {
    return tr(
      `Attenzione ${name(both)}: sciopero e pioggia probabile. Parti con anticipo e controlla le fasce garantite.`,
      `Careful ${name(both)}: a strike and likely rain. Leave early and check the guaranteed service hours.`,
    );
  }
  const strike = strikeDays.findIndex((n) => n > 0);
  if (strike >= 0) {
    return tr(
      `${cap(name(strike))} c’è uno sciopero che riguarda questa zona: verifica il tuo mezzo prima di partire.`,
      `${cap(name(strike))} there is a strike affecting this area: check your transport before you set off.`,
    );
  }
  if (rainy(0)) return tr('Oggi pioggia probabile: i mezzi sono più affollati, considera qualche minuto in più.', 'Rain likely today: public transport will be busier, allow a few extra minutes.');
  if (daily.wind_speed_10m_max[0] >= 50) return tr('Oggi vento forte: possibili rallentamenti su traghetti e linee esposte.', 'Strong wind today: ferries and exposed lines may be slower.');
  return tr('Nessuno sciopero in vista nei prossimi 7 giorni per questa zona.', 'No strikes ahead in the next 7 days for this area.');
}

export default function WeatherSection({ strikes, position }) {
  const { t, lang } = useLang();
  const myPlace = position
    ? { key: 'me', name: position.luogo?.citta || t('La tua posizione', 'Your location'), region: position.luogo?.regione, lat: position.lat, lon: position.lon }
    : null;
  // la città dell'utente compare una volta sola, come "la mia posizione"
  const places = useMemo(() => [
    ...(myPlace ? [myPlace] : []),
    ...CITIES.filter((c) => !myPlace || c.name.toLowerCase() !== (myPlace.name || '').toLowerCase()).map((c) => ({ ...c, key: c.name })),
  ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [position, lang]);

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
      .catch(() => alive && setError(tr('Il meteo non è disponibile in questo momento. Riprova tra qualche minuto.', 'The weather is not available right now. Try again in a few minutes.')));
    return () => {
      alive = false;
    };
  }, [place.lat, place.lon]);

  const daily = data?.daily;
  const strikeDays = daily ? daily.time.map((day) => strikesOn(strikes, place, day).length) : [];
  const now = data?.current;

  return (
    <section className="weather" aria-labelledby="weather-title">
      <div className="weather-head">
        <div>
          <h2 id="weather-title">{t('Meteo per chi viaggia', 'Weather for travellers')}</h2>
          <p>{t('Le previsioni dei prossimi 7 giorni, con i giorni di sciopero segnati.', 'The forecast for the next 7 days, with strike days marked.')}</p>
        </div>
        <div className="weather-places" role="group" aria-label={t('Scegli la località', 'Choose a place')}>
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
              <p className="weather-desc">{describe(now.weather_code).label} {t('a', 'in')} {place.name}</p>
              <p className="weather-meta">
                <span>{t('Percepita', 'Feels like')} {Math.round(now.apparent_temperature)}°</span>
                <span><Wind size={14} aria-hidden="true" /> {Math.round(now.wind_speed_10m)} km/h</span>
                <span><Umbrella size={14} aria-hidden="true" /> {daily.precipitation_probability_max[0]}%</span>
              </p>
            </div>
            <p className="weather-advice">{advice(daily, strikeDays)}</p>
          </div>

          <ol className="weather-days">
            {daily.time.map((day, i) => {
              const d = new Date(`${day}T12:00:00`);
              const strike = strikeDays[i] > 0;
              return (
                <li key={day} className={strike ? 'weather-day weather-day--strike' : 'weather-day'}>
                  <span className="weather-day-name">{i === 0 ? t('oggi', 'today') : shortDay(d)} {d.getDate()}</span>
                  <WeatherIcon code={daily.weather_code[i]} />
                  <span className="weather-day-temp">
                    <strong>{Math.round(daily.temperature_2m_max[i])}°</strong> {Math.round(daily.temperature_2m_min[i])}°
                  </span>
                  <span className="weather-rain" aria-label={`${t('Pioggia', 'Rain')} ${daily.precipitation_probability_max[i]}%`}>
                    <i style={{ '--p': `${daily.precipitation_probability_max[i]}%` }} />
                    {daily.precipitation_probability_max[i]}%
                  </span>
                  {strike && <span className="weather-strike">{strikeDays[i] === 1 ? t('sciopero', 'strike') : t(`${strikeDays[i]} scioperi`, `${strikeDays[i]} strikes`)}</span>}
                </li>
              );
            })}
          </ol>
        </div>
      )}
      <p className="fine-print">{t('Previsioni di Open-Meteo.', 'Forecast by Open-Meteo.')}</p>
    </section>
  );
}
