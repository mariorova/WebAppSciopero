import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { StrikeTicket } from '../components/StrikeDetailModal';
import { FlapText } from '../components/Board';
import { getStrike } from '../services/api';
import { longDate, sectorLabel } from '../lib/strikes';
import { usePageTitle } from '../lib/prefs';

/** Pagina autonoma di uno sciopero: è quella che si apre da un link condiviso. */
export default function StrikePage({ strikes, isLoggedIn, onRequestLogin }) {
  const { id } = useParams();
  const fromList = strikes.find((s) => String(s.id_sciopero) === id);
  const [fetched, setFetched] = useState(null);
  const [state, setState] = useState(fromList ? 'ready' : 'loading');
  const strike = fromList || fetched;

  useEffect(() => {
    if (fromList) return;
    let alive = true;
    getStrike(id)
      .then((s) => {
        if (!alive) return;
        setFetched(s);
        setState(s ? 'ready' : 'missing');
      })
      .catch(() => alive && setState('error'));
    return () => {
      alive = false;
    };
  }, [id, fromList]);

  usePageTitle(strike ? `Sciopero ${sectorLabel(strike.settore)} a ${strike.citta}, ${longDate(strike.data_inizio)}` : 'Sciopero');

  return (
    <div className="page page-strike">
      <Link to="/scioperi" className="back-link"><ArrowLeft size={16} aria-hidden="true" /> Tutti gli scioperi</Link>
      {state === 'loading' && !strike && <div className="board board-empty"><FlapText text="CARICAMENTO" /></div>}
      {!strike && (state === 'missing' || state === 'error') && (
        <div className="board board-empty">
          <FlapText text={state === 'missing' ? 'NON TROVATO' : 'NON DISPONIBILE'} />
          <p>
            {state === 'missing'
              ? 'Questo sciopero non è più in elenco: probabilmente è già concluso.'
              : 'Il server dei dati non risponde. Riprova tra qualche minuto.'}
          </p>
        </div>
      )}
      {strike && <StrikeTicket strike={strike} isLoggedIn={isLoggedIn} onRequestLogin={onRequestLogin} />}
    </div>
  );
}
