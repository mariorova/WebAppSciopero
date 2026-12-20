import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { X, CalendarPlus, ShieldCheck, ExternalLink, Share2, Check, Clock, Ban, Megaphone, Scale } from 'lucide-react';
import { FlapText } from './Board';
import { voteSource } from '../services/api';
import { boardStatus, downloadIcs, longDate, placeLabel, placeName, publishedLabel, regionOf, sectorLabel, timeWindow } from '../lib/strikes';
import { usePrefs } from '../lib/prefs';
import { getLang, tr, useLang } from '../lib/i18n';

const MIT_URL = 'https://scioperi.mit.gov.it/scioperi';
const MIT_NAME = 'Ministero delle Infrastrutture e dei Trasporti (MIT)';

/** Sezione della guida con i diritti del passeggero per il mezzo coinvolto */
const GUIDE_MODE = { Ferroviario: 'treni', Aereo: 'aerei', TPL: 'mezzi', Marittimo: 'traghetti' };
const RELEVANCE_EN = {
  Nazionale: 'National', Regionale: 'Regional', Locale: 'Local', Provinciale: 'Provincial', Interregionale: 'Interregional',
  Territoriale: 'Territorial', Aziendale: 'Company', 'Da definire': 'To be defined',
};

function guideLink(sector) {
  const mode = GUIDE_MODE[sector];
  return mode ? `/guida?mezzo=${mode}#diritti` : '/guida#diritti';
}

/** Fasce in cui il servizio funziona comunque, per ogni azienda coinvolta */
const VISIBLE_ENTI = 3;

/** Le aziende della zona scelta dall'utente ("Per me") vengono prima. */
function sortByPrefs(enti, luoghi) {
  if (!luoghi.length) return enti;
  const mine = (e) => {
    if (!e.zona) return false;
    const zoneRegion = regionOf({ citta: e.zona });
    return luoghi.some((p) => p.toLowerCase() === e.zona.toLowerCase() || p === zoneRegion || regionOf({ citta: p }) === zoneRegion);
  };
  return [...enti.filter(mine), ...enti.filter((e) => !mine(e))];
}

function Guarantees({ data }) {
  const { prefs } = usePrefs();
  const [expanded, setExpanded] = useState(false);
  if (!data) return null;
  const enti = sortByPrefs(data.enti, prefs.luoghi);
  const shown = expanded ? enti : enti.slice(0, VISIBLE_ENTI);
  return (
    <section className="ticket-guarantees" aria-labelledby="guarantees-title">
      <h2 id="guarantees-title"><Clock size={16} aria-hidden="true" /> {tr('Quando si viaggia comunque', 'When services still run')}</h2>
      {data.senza_fasce ? (
        <p className="ticket-warning">
          {tr(
            'Questo sciopero è proclamato senza fasce di garanzia: il servizio può fermarsi per tutta la durata. Le aziende possono comunque garantire alcune corse: controlla il loro avviso.',
            'This strike was called without guaranteed hours: services may stop for its whole duration. Operators may still run some services: check their notice.',
          )}
        </p>
      ) : (
        <p className="guarantee-intro">
          {data.giorno === 'festivo'
            ? tr('Fasce abituali per un giorno festivo.', 'Usual hours for a Sunday or public holiday.')
            : tr('Fasce abituali per un giorno feriale.', 'Usual hours for a weekday.')}{' '}
          {tr(
            'In questi orari le corse sono garantite anche durante lo sciopero; l’azienda le conferma nel suo avviso.',
            'In these hours services are guaranteed even during the strike; the operator confirms them in its notice.',
          )}
        </p>
      )}
      {!data.senza_fasce && (
        <ul className="guarantee-list">
          {shown.map((e) => (
            <li key={e.ente} className="guarantee">
              <div className="guarantee-who">
                <strong>{e.ente}</strong>
                <span>{e.mezzi}</span>
              </div>
              {e.fasce.length > 0 && (
                <p className="guarantee-slots">
                  {e.fasce.map((f) => <span key={f} className="slot">{f}</span>)}
                </p>
              )}
              {e.altre.map((a) => (
                <p key={a.mezzi} className="guarantee-slots guarantee-slots--other">
                  <span className="slot-label">{a.mezzi}</span>
                  {a.fasce.map((f) => <span key={f} className="slot">{f}</span>)}
                </p>
              ))}
              {e.nota && <p className="guarantee-note">{e.nota}</p>}
              {e.fonte && (
                <a className="text-btn" href={e.fonte} target="_blank" rel="noreferrer">
                  <ExternalLink size={14} aria-hidden="true" /> {e.fonte_nome}
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
      {!data.senza_fasce && enti.length > VISIBLE_ENTI && (
        <button type="button" className="text-btn guarantee-more" aria-expanded={expanded} onClick={() => setExpanded((v) => !v)}>
          {expanded ? tr('Mostra meno', 'Show less') : tr(`Mostra altre ${enti.length - VISIBLE_ENTI} aziende`, `Show ${enti.length - VISIBLE_ENTI} more operators`)}
        </button>
      )}
    </section>
  );
}

/** Cronologia degli avvisi pubblicati dalle aziende su questo sciopero */
function Updates({ strike }) {
  const updates = strike.aggiornamenti || [];
  // per un avviso non confermato con un solo messaggio, il testo è già nella scheda
  if (updates.length <= (strike.ufficiale ? 0 : 1)) return null;
  return (
    <section className="ticket-updates" aria-labelledby="updates-title">
      <h2 id="updates-title">
        <Megaphone size={16} aria-hidden="true" /> {tr('Avvisi delle aziende', 'Operator updates')}
        {strike.in_diretta && <span className="updates-live"><span className="live-dot" aria-hidden="true" /> {tr('Aggiornato oggi', 'Updated today')}</span>}
      </h2>
      {getLang() === 'en' && <p className="ticket-original updates-original">Notices as published by the operators, in Italian.</p>}
      <ol className="updates-list">
        {updates.map((u) => (
          <li key={`${u.id}-${u.pubblicato}`}>
            <p className="update-meta">
              <time dateTime={u.pubblicato || undefined}>{publishedLabel(u.pubblicato) || tr('data non indicata', 'date not given')}</time>
              <span>{u.fonte}</span>
            </p>
            <p className="update-text">{u.testo}</p>
            {u.link && (
              <a className="text-btn" href={u.link} target="_blank" rel="noreferrer">
                <ExternalLink size={14} aria-hidden="true" /> {tr('Leggi l’avviso', 'Read the notice')}
              </a>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Contenuto della scheda di uno sciopero: usato sia nella finestra sia nella pagina /sciopero/:id */
export function StrikeTicket({ strike, isLoggedIn, onRequestLogin, closeButton }) {
  const { t, lang } = useLang();
  const [voted, setVoted] = useState({});
  const [voteError, setVoteError] = useState('');
  const [copied, setCopied] = useState(false);

  const status = boardStatus(strike);
  const sameDay = new Date(strike.data_inizio).toDateString() === new Date(strike.data_fine).toDateString();
  // il link condiviso si apre nella stessa lingua
  const shareUrl = `${window.location.origin}/sciopero/${strike.id_sciopero}${lang === 'en' ? '?lang=en' : ''}`;

  const vote = async (source) => {
    if (!isLoggedIn) {
      onRequestLogin();
      return;
    }
    try {
      await voteSource(source.id, true);
      setVoted((v) => ({ ...v, [source.id]: true }));
    } catch (err) {
      setVoteError(err.message || t('Il voto non è stato registrato. Accedi di nuovo e riprova.', 'Your vote was not saved. Sign in again and retry.'));
    }
  };

  const share = async () => {
    const title = t(
      `Sciopero ${sectorLabel(strike.settore)} – ${placeName(strike.citta)}, ${longDate(strike.data_inizio)}`,
      `Strike: ${sectorLabel(strike.settore)} – ${placeName(strike.citta)}, ${longDate(strike.data_inizio)}`,
    );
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
      window.prompt(t('Copia il link dello sciopero', 'Copy the link to this strike'), shareUrl);
    }
  };

  const rows = [
    [t('Azienda', 'Operator'), strike.azienda],
    [t('Personale coinvolto', 'Staff involved'), strike.categoria && strike.categoria !== strike.azienda ? strike.categoria : null],
    [t('Modalità', 'How and when'), strike.modalita],
    [t('Sindacati', 'Unions'), strike.sindacati],
    [t('Rilevanza', 'Scope'), lang === 'en' ? RELEVANCE_EN[strike.rilevanza] || strike.rilevanza : strike.rilevanza],
    [t('Note', 'Notes'), strike.note],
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

      {strike.revocato && (
        <div className="ticket-revoked" role="note">
          <Ban size={20} aria-hidden="true" />
          <p>
            <strong>{t('Sciopero revocato.', 'Strike called off.')}</strong>{' '}
            {t(
              'Il Ministero lo segna come revocato, sospeso o rinviato: i mezzi dovrebbero funzionare regolarmente. Se viene rinviato, la nuova data comparirà sul tabellone.',
              'The Ministry lists it as called off, suspended or postponed: services should run normally. If it is postponed, the new date will appear on the board.',
            )}
          </p>
        </div>
      )}

      <div className="ticket-when">
        <div>
          <span className="ticket-label">{sameDay ? t('Giorno', 'Day') : t('Dal', 'From')}</span>
          <strong>{longDate(strike.data_inizio)}</strong>
        </div>
        {!sameDay && (
          <div>
            <span className="ticket-label">{t('Al', 'To')}</span>
            <strong>{longDate(strike.data_fine)}</strong>
          </div>
        )}
        <div>
          <span className="ticket-label">{t('Orario', 'Time')}</span>
          <strong className="ticket-time">{timeWindow(strike)}</strong>
        </div>
      </div>

      <Guarantees data={strike.fasce_garanzia} />

      {rows.length > 0 ? (
        <dl className="ticket-facts">
          {rows.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
          {lang === 'en' && (
            <p className="ticket-original">Details as published by the Italian Ministry of Transport, in Italian.</p>
          )}
        </dl>
      ) : (
        <p className="ticket-desc">{strike.descrizione_sintetica}</p>
      )}

      <Updates strike={strike} />

      {!strike.ufficiale && !strike.revocato && (
        <p className="ticket-warning">
          {t(
            'Questo sciopero è stato annunciato da un’azienda di trasporto ma non compare ancora nell’elenco del Ministero. Controlla sul sito dell’azienda prima di partire.',
            'A transport operator has announced this strike, but it is not yet on the Ministry’s list. Check the operator’s website before you travel.',
          )}
        </p>
      )}

      <section className="ticket-sources" aria-label={t('Fonti', 'Sources')}>
        <h2>{t('Fonti', 'Sources')}</h2>
        <ul>
          {sources.map((f) => (
            <li key={f.id}>
              <span>{f.nome === MIT_NAME ? t('Ministero dei Trasporti (elenco ufficiale)', 'Italian Ministry of Transport (official list)') : f.nome}</span>
              {!strike.ufficiale && f.nome !== MIT_NAME && (
                <button type="button" className="text-btn" onClick={() => vote(f)} disabled={voted[f.id]}>
                  <ShieldCheck size={15} aria-hidden="true" />
                  {voted[f.id] ? t('Hai confermato questo avviso', 'You confirmed this notice') : t('Confermo, è affidabile', 'I confirm, it is reliable')}
                </button>
              )}
            </li>
          ))}
        </ul>
        {voteError && <p className="form-error" role="alert">{voteError}</p>}
        <Link className="text-btn ticket-report" to={`/supporto?tema=errore&sciopero=${strike.id_sciopero}#scrivici`}>
          {t('Qualcosa non torna? Segnala un errore', 'Something wrong? Report an error')}
        </Link>
      </section>

      <footer className="ticket-actions">
        {!strike.revocato && (
          <button type="button" className="btn btn--primary" onClick={() => downloadIcs(strike)}>
            <CalendarPlus size={17} aria-hidden="true" /> {t('Aggiungi al calendario', 'Add to calendar')}
          </button>
        )}
        {!strike.revocato && (
          <Link className="btn" to={guideLink(strike.settore)}>
            <Scale size={16} aria-hidden="true" /> {t('Rimborsi e diritti', 'Refunds and rights')}
          </Link>
        )}
        <button type="button" className="btn" onClick={share}>
          {copied ? <Check size={16} aria-hidden="true" /> : <Share2 size={16} aria-hidden="true" />}
          {copied ? t('Link copiato', 'Link copied') : t('Condividi', 'Share')}
        </button>
        {strike.ufficiale && (
          <a className="btn" href={MIT_URL} target="_blank" rel="noreferrer">
            <ExternalLink size={16} aria-hidden="true" /> {t('Sito del Ministero', 'Ministry website')}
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
            <button ref={closeRef} className="modal-close" onClick={onClose} aria-label={tr('Chiudi', 'Close')}>
              <X size={18} />
            </button>
          }
        />
      </div>
    </div>
  );
}
