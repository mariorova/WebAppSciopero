import { useEffect, useState } from 'react';
import SectorIcon from './SectorIcon';
import { boardDate, boardWeekday, boardStatus, clock, placeLabel, sectorBoardLabel, timeWindow } from '../lib/strikes';
import { tr } from '../lib/i18n';

/** Testo a palette: ogni carattere è una tessera del tabellone. */
export function FlapText({ text, length, delay = 0, tone }) {
  const chars = (length ? text.padEnd(length).slice(0, length) : text).split('');
  return (
    <span className={`flaps ${tone ? `flaps--${tone}` : ''}`} aria-label={text.trim()} role="text">
      {chars.map((c, i) => (
        <span
          key={i}
          className={`flap ${c === ' ' ? 'flap--blank' : ''}`}
          style={{ '--flip-delay': `${delay + i * 28}ms` }}
          aria-hidden="true"
        >
          {c}
        </span>
      ))}
    </span>
  );
}

/** Orologio da stazione: si aggiorna ogni 15 secondi. */
export function StationClock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(t);
  }, []);
  return (
    <time className="station-clock" dateTime={now.toISOString()}>
      {clock(now)}
    </time>
  );
}

function BoardRow({ strike, index, onOpen }) {
  const status = boardStatus(strike);
  const delay = Math.min(index, 12) * 70;
  return (
    <li>
      <button type="button" className={`board-row board-row--${status.tone}`} onClick={() => onOpen(strike)}>
        <span className="col col-date">
          <FlapText text={boardDate(strike.data_inizio)} length={6} delay={delay} />
          <span className="weekday">{boardWeekday(strike.data_inizio)}</span>
        </span>
        <span className="col col-time">{timeWindow(strike)}</span>
        <span className="col col-place">
          <FlapText text={placeLabel(strike)} length={13} delay={delay + 120} />
        </span>
        <span className="col col-sector">
          <SectorIcon sector={strike.settore} />
          {sectorBoardLabel(strike.settore)}
        </span>
        <span className="col col-company">
          <span className="company-icon"><SectorIcon sector={strike.settore} size={13} /></span>
          {strike.azienda || strike.descrizione_sintetica}
          {!strike.ufficiale && <span className="unverified">{tr('da verificare', 'unconfirmed')}</span>}
        </span>
        <span className={`col col-status status--${status.tone}`}>
          {status.tone === 'live' && <span className="live-dot" aria-hidden="true" />}
          {status.text}
          {strike.in_diretta && <span className="live-updates">{tr('Avvisi di oggi', 'Today’s updates')}</span>}
        </span>
      </button>
    </li>
  );
}

/**
 * Striscia "Avviso ai viaggiatori" che scorre in fondo al tabellone, come nelle stazioni.
 * Con "riduci movimento" attivo resta ferma e mostra il primo avviso.
 */
export function Ticker({ strikes }) {
  if (!strikes.some((s) => !s.revocato)) return null;
  const messages = strikes.filter((s) => !s.revocato).slice(0, 8).map(
    (s) => `${boardDate(s.data_inizio)} ${placeLabel(s)}: ${sectorBoardLabel(s.settore)} ${s.azienda || ''} ${timeWindow(s).toUpperCase()}`.replace(/\s+/g, ' '),
  );
  const text = messages.join('   \u25A0   ');
  // velocità costante: ~7 caratteri al secondo
  const duration = Math.max(30, Math.round(text.length / 7));
  return (
    <div className="ticker" role="note" aria-label={`${tr('Avviso ai viaggiatori', 'Passenger notice')}. ${messages.join('. ')}`}>
      <span className="ticker-label" aria-hidden="true">{tr('Avviso ai viaggiatori', 'Passenger notice')}</span>
      <div className="ticker-window" aria-hidden="true">
        <div className="ticker-track" style={{ '--ticker-duration': `${duration}s` }}>
          <span>{text}</span>
          <span>{text}</span>
        </div>
      </div>
    </div>
  );
}

/**
 * Tabellone degli scioperi.
 * - strikes: elenco già ordinato
 * - title: titolo a sinistra (es. "Prossimi scioperi")
 * - empty: contenuto da mostrare se l'elenco è vuoto
 */
export default function Board({ strikes, title, subtitle, onOpen, empty, footer, loading, ticker, actions }) {
  return (
    <section className="board" aria-label={title}>
      <header className="board-head">
        <div>
          <h2 className="board-title">{title}</h2>
          {subtitle && <p className="board-subtitle">{subtitle}</p>}
        </div>
        <div className="board-head-side">
          {actions}
          <StationClock />
        </div>
      </header>

      <div className="board-columns" aria-hidden="true">
        <span className="col col-date">{tr('Data', 'Date')}</span>
        <span className="col col-time">{tr('Orario', 'Time')}</span>
        <span className="col col-place">{tr('Dove', 'Where')}</span>
        <span className="col col-sector">{tr('Mezzo', 'Transport')}</span>
        <span className="col col-company">{tr('Azienda', 'Operator')}</span>
        <span className="col col-status">{tr('Stato', 'Status')}</span>
      </div>

      {loading ? (
        <div className="board-empty">
          <FlapText text={tr('AGGIORNAMENTO', 'UPDATING')} />
        </div>
      ) : strikes.length === 0 ? (
        <div className="board-empty">{empty}</div>
      ) : (
        <ol className="board-rows">
          {strikes.map((s, i) => (
            <BoardRow key={`${s.id_sciopero}-${s.data_inizio}`} strike={s} index={i} onOpen={onOpen} />
          ))}
        </ol>
      )}

      {footer && <footer className="board-foot">{footer}</footer>}
      {ticker && !loading && <Ticker strikes={ticker} />}
    </section>
  );
}
