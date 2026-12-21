import { useCallback, useEffect, useState } from 'react';
import { TrainFront, TrainFrontTunnel, TramFront, Bus, Ship, CableCar, Plane, Navigation, LocateFixed, RefreshCw, Route } from 'lucide-react';
import { FlapText } from './Board';
import { getNearbyStops } from '../services/api';
import { regionOf, isNational } from '../lib/strikes';
import { isPassenger } from '../lib/prefs';
import { locale, tr, useLang } from '../lib/i18n';

const MODE_ICONS = {
  treno: TrainFront,
  metro: TrainFrontTunnel,
  tram: TramFront,
  bus: Bus,
  nave: Ship,
  funicolare: CableCar,
  aereo: Plane,
};

const MODE_LABELS = {
  treno: ['Treni', 'Trains'],
  metro: ['Metropolitana', 'Metro'],
  tram: ['Tram', 'Trams'],
  bus: ['Bus', 'Buses'],
  nave: ['Traghetti', 'Ferries'],
  funicolare: ['Funicolari e funivie', 'Funiculars and cable cars'],
  aereo: ['Aeroporti', 'Airports'],
};

const km = (d) => `${d.toLocaleString(locale(), { minimumFractionDigits: d < 10 ? 1 : 0, maximumFractionDigits: d < 1 ? 2 : 1 })} km`;

/** Link di Google Maps che apre la navigazione verso la fermata: a piedi se è vicina. */
function mapsLink(stop) {
  const params = new URLSearchParams({
    api: '1',
    destination: `${stop.lat},${stop.lon}`,
    travelmode: stop.distance_km <= 2 ? 'walking' : 'transit',
  });
  return `https://www.google.com/maps/dir/?${params}`;
}

/** Scioperi in programma nella zona dell'utente (stessa regione, stessa città o nazionali). */
function localStrikes(strikes, luogo) {
  if (!luogo || (!luogo.regione && !luogo.citta)) return [];
  // solo mezzi per passeggeri: uno sciopero nazionale del trasporto merci non riguarda chi prende il bus
  return strikes.filter(isPassenger).filter((s) => {
    if (isNational(s)) return true;
    if (luogo.regione && regionOf(s) === luogo.regione) return true;
    return luogo.citta && (s.citta || '').toLowerCase() === luogo.citta.toLowerCase();
  });
}

export default function NearbyPanel({ strikes, onPosition, onOpenRegion, onStops, onPickStop, locateRef }) {
  const { t } = useLang();
  const [status, setStatus] = useState('idle'); // idle | locating | loading | ready | denied | error
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const locate = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setStatus('error');
      setError(tr('Questo browser non permette di leggere la posizione.', 'This browser cannot read your location.'));
      return;
    }
    setStatus('locating');
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        setStatus('loading');
        try {
          const result = await getNearbyStops(coords.latitude, coords.longitude);
          setData(result);
          setStatus('ready');
          onStops?.(result.gruppi);
          onPosition?.({ lat: coords.latitude, lon: coords.longitude, luogo: result.luogo });
        } catch (err) {
          setError(err.message);
          setStatus('error');
        }
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setStatus('denied');
        } else {
          setError(tr('Non è stato possibile trovare la tua posizione. Riprova tra poco.', 'We could not find your location. Try again in a moment.'));
          setStatus('error');
        }
      },
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 5 * 60 * 1000 },
    );
  }, [onPosition, onStops]);

  // il tragitto può chiedere la posizione ("Usa la mia posizione" nel campo Da)
  useEffect(() => {
    if (locateRef) locateRef.current = locate;
  }, [locate, locateRef]);

  // Se l'utente ha già dato il permesso in passato, cerchiamo subito senza chiedere di nuovo
  useEffect(() => {
    if (!navigator.permissions?.query) return;
    navigator.permissions
      .query({ name: 'geolocation' })
      .then((p) => {
        if (p.state === 'granted') locate();
      })
      .catch(() => {});
  }, [locate]);

  const nearbyStrikes = data ? localStrikes(strikes, data.luogo) : [];
  const where = data?.luogo ? [data.luogo.citta, data.luogo.regione].filter(Boolean).join(', ') : '';

  return (
    <section className="side-panel nearby" aria-labelledby="nearby-title">
      <header className="side-head">
        <h2 id="nearby-title">{t('Vicino a te', 'Near you')}</h2>
        {status === 'ready' && (
          <button type="button" className="icon-btn icon-btn--small" onClick={locate} aria-label={t('Aggiorna le fermate vicine', 'Refresh nearby stops')}>
            <RefreshCw size={15} />
          </button>
        )}
      </header>

      {(status === 'idle' || status === 'denied') && (
        <div className="nearby-intro">
          <p>
            {t(
              'Condividi la tua posizione per vedere stazioni e fermate di treni, metro, tram, bus e traghetti entro 10 km, con la distanza e la navigazione su Google Maps.',
              'Share your location to see train, metro, tram, bus and ferry stops within 10 km, with the distance and directions on Google Maps.',
            )}
          </p>
          {status === 'denied' && (
            <p className="nearby-warning" role="alert">
              {t(
                'Hai negato l’accesso alla posizione. Per attivarlo, tocca l’icona a sinistra dell’indirizzo nella barra del browser e consenti la posizione per questo sito.',
                'You blocked location access. To turn it on, tap the icon to the left of the address in your browser bar and allow location for this site.',
              )}
            </p>
          )}
          <button type="button" className="btn btn--primary btn--block" onClick={locate}>
            <LocateFixed size={17} aria-hidden="true" /> {t('Usa la mia posizione', 'Use my location')}
          </button>
          <p className="fine-print">{t('La posizione serve solo a cercare le fermate e non viene salvata.', 'Your location is only used to find stops and is not saved.')}</p>
        </div>
      )}

      {(status === 'locating' || status === 'loading') && (
        <div className="nearby-loading" aria-live="polite">
          <FlapText text={status === 'locating' ? t('POSIZIONE', 'LOCATING') : t('RICERCA', 'SEARCHING')} />
          <p>{status === 'locating' ? t('Sto leggendo la tua posizione…', 'Reading your location…') : t('Cerco le fermate entro 10 km…', 'Looking for stops within 10 km…')}</p>
        </div>
      )}

      {status === 'error' && (
        <div className="nearby-intro">
          <p className="nearby-warning" role="alert">{error}</p>
          <button type="button" className="btn btn--block" onClick={locate}>{t('Riprova', 'Try again')}</button>
        </div>
      )}

      {status === 'ready' && data && (
        <>
          {where && (
            <div className="nearby-place">
              <p>{t('Sei a', 'You are in')} <strong>{where}</strong></p>
              {data.luogo?.regione && (
                <button type="button" className="text-btn" onClick={() => onOpenRegion(data.luogo.regione)}>
                  {nearbyStrikes.length === 0
                    ? t('Nessuno sciopero in programma qui', 'No strikes scheduled here')
                    : nearbyStrikes.length === 1
                      ? t('1 sciopero di mezzi per passeggeri in programma qui', '1 passenger transport strike scheduled here')
                      : t(`${nearbyStrikes.length} scioperi di mezzi per passeggeri in programma qui`, `${nearbyStrikes.length} passenger transport strikes scheduled here`)}
                </button>
              )}
            </div>
          )}

          {data.gruppi.length === 0 ? (
            <p className="fine-print">{t('Nessuna fermata trovata entro 10 km.', 'No stops found within 10 km.')}</p>
          ) : (
            <div className="stop-groups">
              {data.gruppi.map((g) => {
                const Icon = MODE_ICONS[g.mode] || Bus;
                return (
                  <div key={g.mode} className="stop-group">
                    <h3>
                      <span className="pictogram" aria-hidden="true"><Icon size={15} strokeWidth={2.2} /></span>
                      {MODE_LABELS[g.mode] ? t(...MODE_LABELS[g.mode]) : g.label}
                    </h3>
                    <ul>
                      {g.stops.map((s) => (
                        <li key={`${s.name}-${s.lat}`}>
                          <span className="stop-name">{s.name}</span>
                          <span className="stop-distance">{km(s.distance_km)}</span>
                          {onPickStop && (
                            <button
                              type="button"
                              className="stop-nav stop-pick"
                              onClick={() => onPickStop({ ...s, nonce: Date.now() })}
                              aria-label={t(`Parti da ${s.name}: usala come partenza del tragitto`, `Start from ${s.name}: use it as your journey start`)}
                              title={t('Parti da qui', 'Start from here')}
                            >
                              <Route size={15} aria-hidden="true" />
                            </button>
                          )}
                          <a
                            className="stop-nav"
                            href={mapsLink(s)}
                            target="_blank"
                            rel="noreferrer"
                            aria-label={t(`Naviga verso ${s.name} con Google Maps`, `Directions to ${s.name} on Google Maps`)}
                            title={t('Naviga con Google Maps', 'Directions on Google Maps')}
                          >
                            <Navigation size={15} aria-hidden="true" />
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          )}
          <p className="fine-print">{t('Fermate dagli orari ufficiali delle aziende, tramite Transitous.', 'Stops from the operators’ official timetables, via Transitous.')}</p>
        </>
      )}
    </section>
  );
}
