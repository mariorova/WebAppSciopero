import { useEffect, useRef, useState } from 'react';
import { X, CalendarPlus, ShieldCheck, ExternalLink, Share2, Check } from 'lucide-react';
import { FlapText } from './Board';
import { voteSource } from '../services/api';
import { boardStatus, downloadIcs, longDate, placeLabel, sectorLabel, timeWindow } from '../lib/strikes';

const MIT_URL = 'https://scioperi.mit.gov.it/scioperi';
const MIT_NAME = 'Ministero delle Infrastrutture e dei Trasporti (MIT)';

/** Contenuto della scheda di uno sciopero: usato sia nella finestra sia nella pagina /sciopero/:id */
export function StrikeTicket({ strike, isLoggedIn, onRequestLogin, closeButton }) {
  const [voted, setVoted] = useState({});
  const [voteError, setVoteError] = useState('');
  const [copied, setCopied] = useState(false);

  const status = boardStatus(strike);
  const sameDay = new Date(strike.data_inizio).toDateString() === new Date(strike.data_fine).toDateString();
  const shareUrl = `${window.location.origin}/sciopero/${strike.id_sciopero}`;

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

  const share = async () => {
    const title = `Sciopero ${sectorLabel(strike.settore)} – ${strike.citta}, ${longDate(strike.data_inizio)}`;
    if (navigator.share) {
      try {
        await navigator.share({ title, url: shareUrl });
        return;
      } catch {
        // condivisione annullata: si prova a copiare il link
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt('Copia il link dello sciopero', shareUrl);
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

  // Il voto ha senso solo per le fonti non ufficiali (avvisi da confermare)
  const sources = strike.fonti || [];

  return (
    <article className="ticket" aria-labelledby="ticket-title">
      {closeButton}
      <header className="ticket-head">
        <p className={`ticket-status status--${status.tone}`}>
          {status.tone === 'live' && <span className="live-dot" aria-hidden="true" />}
          {status.text}
        </p>
        <h1 id="ticket-title" className="ticket-place">
          <FlapText text={placeLabel(strike)} />
        </h1>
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
          Questo sciopero è stato annunciato da un’azienda di trasporto ma non compare ancora nell’elenco del
          Ministero. Controlla sul sito dell’azienda prima di partire.
        </p>
      )}

      <section className="ticket-sources" aria-label="Fonti">
        <h2>Fonti</h2>
        <ul>
          {sources.map((f) => (
            <li key={f.id}>
              <span>{f.nome === MIT_NAME ? 'Ministero dei Trasporti (elenco ufficiale)' : f.nome}</span>
              {!strike.ufficiale && f.nome !== MIT_NAME && (
                <button type="button" className="text-btn" onClick={() => vote(f)} disabled={voted[f.id]}>
                  <ShieldCheck size={15} aria-hidden="true" />
                  {voted[f.id] ? 'Hai confermato questo avviso' : 'Confermo, è affidabile'}
                </button>
              )}
            </li>
          ))}
        </ul>
        {voteError && <p className="form-error" role="alert">{voteError}</p>}
      </section>

      <footer className="ticket-actions">
        <button type="button" className="btn btn--primary" onClick={() => downloadIcs(strike)}>
          <CalendarPlus size={17} aria-hidden="true" /> Aggiungi al calendario
        </button>
        <button type="button" className="btn" onClick={share}>
          {copied ? <Check size={16} aria-hidden="true" /> : <Share2 size={16} aria-hidden="true" />}
          {copied ? 'Link copiato' : 'Condividi'}
        </button>
        {strike.ufficiale && (
          <a className="btn" href={MIT_URL} target="_blank" rel="noreferrer">
            <ExternalLink size={16} aria-hidden="true" /> Sito del Ministero
          </a>
        )}
      </footer>
    </article>
  );
}

/** Finestra sopra la pagina corrente (aperta dal tabellone) */
export default function StrikeDetailModal({ strike, onClose, isLoggedIn, onRequestLogin }) {
  const closeRef = useRef(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (!strike) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content ticket-modal" role="dialog" aria-modal="true" aria-labelledby="ticket-title" onClick={(e) => e.stopPropagation()}>
        <StrikeTicket
          strike={strike}
          isLoggedIn={isLoggedIn}
          onRequestLogin={onRequestLogin}
          closeButton={
            <button ref={closeRef} className="modal-close" onClick={onClose} aria-label="Chiudi">
              <X size={18} />
            </button>
          }
        />
      </div>
    </div>
  );
}
