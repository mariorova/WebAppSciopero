import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { StrikeTicket } from '../components/StrikeDetailModal';
import { FlapText } from '../components/Board';
import { getStrike } from '../services/api';
import { longDate, placeName, sectorLabel } from '../lib/strikes';
import { useLang } from '../lib/i18n';
import { usePageTitle } from '../lib/prefs';

/** Pagina autonoma di uno sciopero: è quella che si apre da un link condiviso. */
export default function StrikePage({ strikes, isLoggedIn, onRequestLogin }) {
  const { id } = useParams();
  const { t, lang } = useLang();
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
  }, [id, fromList, lang]);

  usePageTitle(strike
    ? t(`Sciopero ${sectorLabel(strike.settore)} a ${placeName(strike.citta)}, ${longDate(strike.data_inizio)}`,
      `${sectorLabel(strike.settore)} strike in ${placeName(strike.citta)}, ${longDate(strike.data_inizio)}`)
    : t('Sciopero', 'Strike'));

  return (
    <div className="page page-strike">
      <Link to="/scioperi" className="back-link"><ArrowLeft size={16} aria-hidden="true" /> {t('Tutti gli scioperi', 'All strikes')}</Link>
      {state === 'loading' && !strike && <div className="board board-empty"><FlapText text={t('CARICAMENTO', 'LOADING')} /></div>}
      {!strike && (state === 'missing' || state === 'error') && (
        <div className="board board-empty">
          <FlapText text={state === 'missing' ? t('NON TROVATO', 'NOT FOUND') : t('NON DISPONIBILE', 'UNAVAILABLE')} />
          <p>
            {state === 'missing'
              ? t('Questo sciopero non è più in elenco: probabilmente è già concluso.', 'This strike is no longer listed: it has probably ended.')
              : t('Il server dei dati non risponde. Riprova tra qualche minuto.', 'The data server is not responding. Try again in a few minutes.')}
          </p>
        </div>
      )}
      {strike && <StrikeTicket strike={strike} isLoggedIn={isLoggedIn} onRequestLogin={onRequestLogin} />}
    </div>
  );
}
