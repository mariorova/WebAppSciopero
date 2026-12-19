import { useEffect, useState } from 'react';
import { boardDate, boardWeekday, boardStatus, clock, placeLabel, sectorBoardLabel, timeWindow } from '../lib/strikes';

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
        <span className="col col-sector">{sectorBoardLabel(strike.settore)}</span>
        <span className="col col-company">
          {strike.azienda || strike.descrizione_sintetica}
          {!strike.ufficiale && <span className="unverified">da verificare</span>}
        </span>
        <span className={`col col-status status--${status.tone}`}>
          {status.tone === 'live' && <span className="live-dot" aria-hidden="true" />}
          {status.text}
        </span>
      </button>
    </li>
  );
}

/**
 * Tabellone degli scioperi.
 * - strikes: elenco già ordinato
 * - title: titolo a sinistra (es. "Prossimi scioperi")
 * - empty: contenuto da mostrare se l'elenco è vuoto
 */
export default function Board({ strikes, title, subtitle, onOpen, empty, footer, loading }) {
  return (
    <section className="board" aria-label={title}>
      <header className="board-head">
        <div>
          <h2 className="board-title">{title}</h2>
          {subtitle && <p className="board-subtitle">{subtitle}</p>}
        </div>
        <StationClock />
      </header>

      <div className="board-columns" aria-hidden="true">
        <span className="col col-date">Data</span>
        <span className="col col-time">Orario</span>
        <span className="col col-place">Dove</span>
        <span className="col col-sector">Mezzo</span>
        <span className="col col-company">Azienda</span>
        <span className="col col-status">Stato</span>
      </div>

      {loading ? (
        <div className="board-empty">
          <FlapText text="AGGIORNAMENTO" />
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
    </section>
  );
}
