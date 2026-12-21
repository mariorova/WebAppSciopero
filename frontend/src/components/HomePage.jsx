import { useCallback, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, TriangleAlert, CircleCheck } from 'lucide-react';
import Board, { FlapText } from './Board';
import ItalyMap from './ItalyMap';
import UpcomingStrip from './UpcomingStrip';
import NearbyPanel from './NearbyPanel';
import JourneyPanel from './JourneyPanel';
import WeatherSection from './WeatherSection';
import ErrorBoundary from './ErrorBoundary';
import { activeOnly, christmasTruce, daysFromToday, dayDate, longDate, placeName, regionOf, isNational } from '../lib/strikes';
import { locale, tr, useLang } from '../lib/i18n';
import { usePrefs, isForMe } from '../lib/prefs';

/** Stato della circolazione: titolo forte e una riga di spiegazione */
function statusInfo(strikes) {
  const live = strikes.filter((s) => s.stato === 'in_corso');
  if (live.length > 0) {
    return {
      tone: 'live',
      Icon: TriangleAlert,
      title: live.length === 1
        ? tr('C’è uno sciopero in corso', 'A strike is on right now')
        : tr(`${live.length} scioperi in corso adesso`, `${live.length} strikes on right now`),
      detail: tr('Apri il tabellone per vedere dove e fino a che ora.', 'Check the board to see where and until when.'),
    };
  }
  const truce = christmasTruce();
  if (truce) {
    return {
      tone: 'ok',
      Icon: ShieldCheck,
      title: tr('Tregua natalizia', 'Christmas strike truce'),
      detail: tr(
        `Fino a ${longDate(truce.end.toISOString())} gli scioperi nei trasporti passeggeri non sono ammessi.`,
        `Until ${longDate(truce.end.toISOString())} strikes in passenger transport are not allowed.`,
      ),
    };
  }
  return {
    tone: 'ok',
    Icon: CircleCheck,
    title: tr('Circolazione regolare', 'Services running normally'),
    detail: tr('Nessuno sciopero in corso in questo momento.', 'No strikes are on at the moment.'),
  };
}

function StatusBar({ strikes }) {
  const { tone, Icon, title, detail } = statusInfo(strikes);
  const next = strikes.find((s) => s.stato === 'in_programma');
  const days = next ? daysFromToday(next.data_inizio) : null;

  return (
    <div className="status-bar">
      <div className={`status-notice status-notice--${tone}`} role="status">
        <span className="status-icon" aria-hidden="true"><Icon size={24} strokeWidth={2.2} /></span>
        <div>
          <p className="status-title">{title}</p>
          <p className="status-detail">{detail}</p>
        </div>
      </div>

      {next && (
        <div className="status-countdown">
          <p className="status-countdown-label">{tr('Prossimo sciopero', 'Next strike')}</p>
          <div className="status-countdown-value">
            {days <= 0 ? (
              <FlapText text={tr('OGGI', 'TODAY')} />
            ) : days === 1 ? (
              <FlapText text={tr('DOMANI', 'TOMORROW')} />
            ) : (
              <>
                <FlapText text={String(days).padStart(2, '0')} />
                <span>{tr('giorni', 'days')}</span>
              </>
            )}
          </div>
          <p className="status-countdown-date">
            {dayDate(next.data_inizio)}
            {next.citta && ` · ${placeName(next.citta)}`}
          </p>
        </div>
      )}
    </div>
  );
}

function MapPanel({ strikes, onOpen, goTo }) {
  const [region, setRegion] = useState(null);
  const regional = useMemo(
    () => (region ? strikes.filter((s) => regionOf(s) === region || isNational(s)) : []),
    [strikes, region],
  );

  return (
    <section className="side-panel map-side" aria-labelledby="map-side-title">
      <header className="side-head">
        <h2 id="map-side-title">{tr('Dove si sciopera', 'Where strikes are')}</h2>
        <button type="button" className="text-btn" onClick={() => goTo('mappa', { region })}>{tr('Mappa completa', 'Full map')}</button>
      </header>
      <ItalyMap strikes={strikes} selected={region} onSelect={setRegion} />
      {region ? (
        <ul className="mini-list">
          {regional.slice(0, 5).map((s) => (
            <li key={s.id_sciopero}>
              <button type="button" onClick={() => onOpen(s)}>
                <span className="mini-date">{new Date(s.data_inizio).toLocaleDateString(locale(), { day: '2-digit', month: 'short' })}</span>
                <span className="mini-what">{s.azienda || s.descrizione_sintetica}</span>
                <span className="mini-where">{placeName(s.citta)}</span>
              </button>
            </li>
          ))}
          {regional.length > 5 && (
            <li>
              <button type="button" className="text-btn" onClick={() => goTo('mappa', { region })}>
                {tr(`Altri ${regional.length - 5} in ${region}`, `${regional.length - 5} more in ${region}`)}
              </button>
            </li>
          )}
          {regional.length === 0 && <li className="mini-empty">{tr(`Nessuno sciopero in programma in ${region}.`, `No strikes scheduled in ${region}.`)}</li>}
        </ul>
      ) : (
        <p className="fine-print">{tr('Tocca una regione per vedere i suoi scioperi.', 'Tap a region to see its strikes.')}</p>
      )}
    </section>
  );
}

/** Selettore "Per me / Tutti" in testa al tabellone */
function ScopeSwitch({ scope, setScope, hasPrefs }) {
  return (
    <div className="scope-switch" role="group" aria-label={tr('Quali scioperi mostrare', 'Which strikes to show')}>
      {hasPrefs ? (
        <button type="button" className={scope === 'perme' ? 'is-on' : ''} aria-pressed={scope === 'perme'} onClick={() => setScope('perme')}>
          {tr('Per me', 'For me')}
        </button>
      ) : (
        <Link to="/account" title={tr('Scegli le tue città e i tuoi mezzi', 'Choose your cities and transport')}>{tr('Per me', 'For me')}</Link>
      )}
      <button type="button" className={scope === 'tutti' ? 'is-on' : ''} aria-pressed={scope === 'tutti'} onClick={() => setScope('tutti')}>
        {tr('Tutti', 'All')}
      </button>
    </div>
  );
}

export default function HomePage({ strikes, loading, error, onOpen, goTo }) {
  const { t } = useLang();
  const [position, setPosition] = useState(null);
  const { prefs, hasPrefs } = usePrefs();
  const [scopeChoice, setScope] = useState(null);
  const scope = scopeChoice || (hasPrefs ? 'perme' : 'tutti');
  const shown = useMemo(() => (scope === 'perme' ? strikes.filter((s) => isForMe(s, prefs)) : strikes), [scope, strikes, prefs]);
  const next = shown.slice(0, 10);
  // i revocati restano visibili sul tabellone, ma non contano per lo stato, la mappa e il calendario
  const active = useMemo(() => activeOnly(strikes), [strikes]);
  const shownActive = useMemo(() => activeOnly(shown), [shown]);
  const handlePosition = useCallback((p) => setPosition(p), []);
  // fermate vicine: diventano suggerimenti di partenza per "Il mio tragitto"
  const [nearbyStops, setNearbyStops] = useState(null);
  const [pickedOrigin, setPickedOrigin] = useState(null);
  const locateRef = useRef(null);

  return (
    <div className="page page-home">
      <div className="home-grid">
        <div className="home-main">
          <StatusBar strikes={shownActive} />

          <Board
            title={scope === 'perme' ? t('Prossimi scioperi per te', 'Upcoming strikes for you') : t('Prossimi scioperi', 'Upcoming strikes')}
            actions={<ScopeSwitch scope={scope} setScope={setScope} hasPrefs={hasPrefs} />}
            subtitle={t('Dal Ministero delle Infrastrutture e dei Trasporti e dalle aziende di trasporto', 'From the Italian Ministry of Transport and the transport operators')}
            strikes={next}
            ticker={shown}
            loading={loading}
            onOpen={onOpen}
            empty={
              error ? (
                <>
                  <FlapText text={t('SERVIZIO SOSPESO', 'SERVICE SUSPENDED')} />
                  <p>{error} {t('Avvia il backend e ricarica la pagina.', 'Start the backend and reload the page.')}</p>
                </>
              ) : (
                <>
                  <FlapText text={t('NESSUNO SCIOPERO', 'NO STRIKES')} />
                  <p>
                    {scope === 'perme'
                      ? t('Nessuno sciopero in programma nelle tue città per i tuoi mezzi.', 'No strikes scheduled in your cities for your transport.')
                      : t('Non ci sono scioperi in programma nelle prossime settimane.', 'No strikes scheduled in the coming weeks.')}
                  </p>
                </>
              )
            }
            footer={
              shown.length > next.length && (
                <Link className="text-btn" to={scope === 'perme' ? '/scioperi?perme=1' : '/scioperi'}>
                  {scope === 'perme'
                    ? t(`Vedi tutti i ${shownActive.length} scioperi che ti riguardano`, `See all ${shownActive.length} strikes that affect you`)
                    : t(`Vedi tutti i ${shownActive.length} scioperi in programma`, `See all ${shownActive.length} scheduled strikes`)}
                </Link>
              )
            }
          />
        </div>

        <aside className="home-left" aria-label={t('Scioperi sul mio tragitto e fermate vicine', 'Strikes on my commute and stops near you')}>
          <ErrorBoundary name="tragitto">
            <JourneyPanel
              strikes={strikes}
              onOpen={onOpen}
              nearbyStops={nearbyStops}
              position={position}
              pickedOrigin={pickedOrigin}
              onRequestLocation={() => locateRef.current?.()}
            />
          </ErrorBoundary>
          <ErrorBoundary name="fermate vicine">
            <NearbyPanel
              strikes={active}
              onPosition={handlePosition}
              onOpenRegion={(r) => goTo('mappa', { region: r })}
              onStops={setNearbyStops}
              onPickStop={setPickedOrigin}
              locateRef={locateRef}
            />
          </ErrorBoundary>
        </aside>

        <aside className="home-right" aria-label={t('Mappa degli scioperi', 'Strike map')}>
          <ErrorBoundary name="mappa">
            <MapPanel strikes={active} onOpen={onOpen} goTo={goTo} />
          </ErrorBoundary>
        </aside>
      </div>

      <ErrorBoundary name="prossime settimane">
        {active.length > 0 && <UpcomingStrip strikes={active} onPickDay={(day) => goTo('scioperi', { day })} />}
      </ErrorBoundary>

      <ErrorBoundary name="meteo">
        <WeatherSection strikes={active} position={position} />
      </ErrorBoundary>
    </div>
  );
}
