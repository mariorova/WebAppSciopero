import { useEffect, useRef, useState } from 'react';
import { X, CalendarPlus, ShieldCheck, ExternalLink } from 'lucide-react';
import { FlapText } from './Board';
import { voteSource } from '../services/api';
import { boardStatus, downloadIcs, longDate, placeLabel, sectorLabel, timeWindow } from '../lib/strikes';

const MIT_URL = 'https://scioperi.mit.gov.it/scioperi';

export default function StrikeDetailModal({ strike, isOpen, onClose, isLoggedIn, onRequestLogin }) {
  const [voted, setVoted] = useState({});
  const [voteError, setVoteError] = useState('');
  const closeRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    setVoteError('');
    closeRef.current?.focus();
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen || !strike) return null;

  const status = boardStatus(strike);
  const sameDay = new Date(strike.data_inizio).toDateString() === new Date(strike.data_fine).toDateString();

  const vote = async (source) => {
    if (!isLoggedIn) {
      onRequestLogin();
      return;
    }
    try {
      await voteSource(source.id, true);
      setVoted((v) => ({ ...v, [source.id]: true }));
    } catch (err) {
      setVoteError(err.message || 'Il voto non è stato registrato. Accedi di nuovo e riprova.');
    }
  };

  const rows = [
    ['Azienda', strike.azienda],
    ['Personale coinvolto', strike.categoria && strike.categoria !== strike.azienda ? strike.categoria : null],
    ['Modalità', strike.modalita],
    ['Sindacati', strike.sindacati],
    ['Rilevanza', strike.rilevanza],
    ['Note', strike.note],
  ].filter(([, v]) => v);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content ticket"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ticket-title"
        onClick={(e) => e.stopPropagation()}
      >
        <button ref={closeRef} className="modal-close" onClick={onClose} aria-label="Chiudi">
          <X size={18} />
        </button>

        <header className="ticket-head">
          <p className={`ticket-status status--${status.tone}`}>
            {status.tone === 'live' && <span className="live-dot" aria-hidden="true" />}
            {status.text}
          </p>
          <h2 id="ticket-title" className="ticket-place">
            <FlapText text={placeLabel(strike)} />
          </h2>
          <p className="ticket-sector">{sectorLabel(strike.settore)}</p>
        </header>

        <div className="ticket-when">
          <div>
            <span className="ticket-label">{sameDay ? 'Giorno' : 'Dal'}</span>
            <strong>{longDate(strike.data_inizio)}</strong>
          </div>
          {!sameDay && (
            <div>
              <span className="ticket-label">Al</span>
              <strong>{longDate(strike.data_fine)}</strong>
            </div>
          )}
          <div>
            <span className="ticket-label">Orario</span>
            <strong className="ticket-time">{timeWindow(strike)}</strong>
          </div>
        </div>

        {rows.length > 0 ? (
          <dl className="ticket-facts">
            {rows.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="ticket-desc">{strike.descrizione_sintetica}</p>
        )}

        {!strike.ufficiale && (
          <p className="ticket-warning">
            Questo sciopero è stato segnalato da una notizia ma non compare ancora nell’elenco del Ministero.
            Controlla sul sito dell’azienda di trasporto prima di partire.
          </p>
        )}

        <section className="ticket-sources" aria-label="Fonti">
          <h3>Fonti</h3>
          <ul>
            {(strike.fonti || []).map((f) => (
              <li key={f.id}>
                <span>{f.nome}</span>
                <button type="button" className="text-btn" onClick={() => vote(f)} disabled={voted[f.id]}>
                  <ShieldCheck size={15} aria-hidden="true" />
                  {voted[f.id] ? 'Hai confermato questa fonte' : 'Conferma che è affidabile'}
                </button>
              </li>
            ))}
          </ul>
          {voteError && <p className="form-error" role="alert">{voteError}</p>}
        </section>

        <footer className="ticket-actions">
          <button type="button" className="btn btn--primary" onClick={() => downloadIcs(strike)}>
            <CalendarPlus size={17} aria-hidden="true" /> Aggiungi al calendario
          </button>
          {strike.ufficiale && (
            <a className="btn" href={MIT_URL} target="_blank" rel="noreferrer">
              <ExternalLink size={16} aria-hidden="true" /> Apri sul sito del Ministero
            </a>
          )}
        </footer>
      </div>
    </div>
  );
}
