import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, TriangleAlert, CircleCheck } from 'lucide-react';
import Board, { FlapText } from './Board';
import ItalyMap from './ItalyMap';
import UpcomingStrip from './UpcomingStrip';
import NearbyPanel from './NearbyPanel';
import WeatherSection from './WeatherSection';
import { activeOnly, christmasTruce, daysFromToday, longDate, regionOf, isNational } from '../lib/strikes';
import { usePrefs, isForMe } from '../lib/prefs';

/** Stato della circolazione: titolo forte e una riga di spiegazione */
function statusInfo(strikes) {
  const live = strikes.filter((s) => s.stato === 'in_corso');
  if (live.length > 0) {
    return {
      tone: 'live',
      Icon: TriangleAlert,
      title: live.length === 1 ? 'C’è uno sciopero in corso' : `${live.length} scioperi in corso adesso`,
      detail: 'Apri il tabellone per vedere dove e fino a che ora.',
    };
  }
  const truce = christmasTruce();
  if (truce) {
    return {
      tone: 'ok',
      Icon: ShieldCheck,
      title: 'Tregua natalizia',
      detail: `Fino a ${longDate(truce.end.toISOString())} gli scioperi nei trasporti passeggeri non sono ammessi.`,
    };
  }
  return {
    tone: 'ok',
    Icon: CircleCheck,
    title: 'Circolazione regolare',
    detail: 'Nessuno sciopero in corso in questo momento.',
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
          <p className="status-countdown-label">Prossimo sciopero</p>
          <div className="status-countdown-value">
            {days <= 0 ? (
              <FlapText text="OGGI" />
            ) : days === 1 ? (
              <FlapText text="DOMANI" />
            ) : (
              <>
                <FlapText text={String(days).padStart(2, '0')} />
                <span>giorni</span>
              </>
            )}
          </div>
          <p className="status-countdown-date">
            {new Date(next.data_inizio).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })}
            {next.citta && ` · ${next.citta}`}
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
        <h2 id="map-side-title">Dove si sciopera</h2>
        <button type="button" className="text-btn" onClick={() => goTo('mappa', { region })}>Mappa completa</button>
      </header>
      <ItalyMap strikes={strikes} selected={region} onSelect={setRegion} />
      {region ? (
        <ul className="mini-list">
          {regional.slice(0, 5).map((s) => (
            <li key={s.id_sciopero}>
              <button type="button" onClick={() => onOpen(s)}>
                <span className="mini-date">{new Date(s.data_inizio).toLocaleDateString('it-IT', { day: '2-digit', month: 'short' })}</span>
                <span className="mini-what">{s.azienda || s.descrizione_sintetica}</span>
                <span className="mini-where">{s.citta}</span>
              </button>
            </li>
          ))}
          {regional.length > 5 && (
            <li>
              <button type="button" className="text-btn" onClick={() => goTo('mappa', { region })}>
                Altri {regional.length - 5} in {region}
              </button>
            </li>
          )}
          {regional.length === 0 && <li className="mini-empty">Nessuno sciopero in programma in {region}.</li>}
        </ul>
      ) : (
        <p className="fine-print">Tocca una regione per vedere i suoi scioperi.</p>
      )}
    </section>
  );
}

/** Selettore "Per me / Tutti" in testa al tabellone */
function ScopeSwitch({ scope, setScope, hasPrefs }) {
  return (
    <div className="scope-switch" role="group" aria-label="Quali scioperi mostrare">
      {hasPrefs ? (
        <button type="button" className={scope === 'perme' ? 'is-on' : ''} aria-pressed={scope === 'perme'} onClick={() => setScope('perme')}>
          Per me
        </button>
      ) : (
        <Link to="/account" title="Scegli le tue città e i tuoi mezzi">Per me</Link>
      )}
      <button type="button" className={scope === 'tutti' ? 'is-on' : ''} aria-pressed={scope === 'tutti'} onClick={() => setScope('tutti')}>
        Tutti
      </button>
    </div>
  );
}

export default function HomePage({ strikes, loading, error, onOpen, goTo }) {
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

  return (
    <div className="page page-home">
      <div className="home-grid">
        <div className="home-main">
          <StatusBar strikes={shownActive} />

          <Board
            title={scope === 'perme' ? 'Prossimi scioperi per te' : 'Prossimi scioperi'}
            actions={<ScopeSwitch scope={scope} setScope={setScope} hasPrefs={hasPrefs} />}
            subtitle="Dal Ministero delle Infrastrutture e dei Trasporti e dalle aziende di trasporto"
            strikes={next}
            ticker={shown}
            loading={loading}
            onOpen={onOpen}
            empty={
              error ? (
                <>
                  <FlapText text="SERVIZIO SOSPESO" />
                  <p>{error} Avvia il backend e ricarica la pagina.</p>
                </>
              ) : (
                <>
                  <FlapText text="NESSUNO SCIOPERO" />
                  <p>
                    {scope === 'perme'
                      ? 'Nessuno sciopero in programma nelle tue città per i tuoi mezzi.'
                      : 'Non ci sono scioperi in programma nelle prossime settimane.'}
                  </p>
                </>
              )
            }
            footer={
              shown.length > next.length && (
                <Link className="text-btn" to={scope === 'perme' ? '/scioperi?perme=1' : '/scioperi'}>
                  Vedi tutti i {shownActive.length} scioperi {scope === 'perme' ? 'che ti riguardano' : 'in programma'}
                </Link>
              )
            }
          />
        </div>

        <aside className="home-left" aria-label="Fermate vicine">
          <NearbyPanel strikes={active} onPosition={handlePosition} onOpenRegion={(r) => goTo('mappa', { region: r })} />
        </aside>

        <aside className="home-right" aria-label="Mappa degli scioperi">
          <MapPanel strikes={active} onOpen={onOpen} goTo={goTo} />
        </aside>
      </div>

      {active.length > 0 && <UpcomingStrip strikes={active} onPickDay={(day) => goTo('scioperi', { day })} />}

      <WeatherSection strikes={active} position={position} />
    </div>
  );
}
