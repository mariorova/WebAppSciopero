import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Board, { FlapText } from './Board';
import ItalyMap from './ItalyMap';
import { activeOnly, regionOf, isNational } from '../lib/strikes';
import { usePageTitle } from '../lib/prefs';
import { useLang } from '../lib/i18n';

export default function MapPage({ strikes, loading, onOpen }) {
  // La regione scelta è nell'indirizzo: /mappa/Campania
  const { regione } = useParams();
  const navigate = useNavigate();
  const region = regione ? decodeURIComponent(regione) : null;
  const setRegion = (r) => navigate(r ? `/mappa/${encodeURIComponent(r)}` : '/mappa', { replace: true });
  const { t } = useLang();
  usePageTitle(region ? t(`Scioperi in ${region}`, `Strikes in ${region}`) : t('Mappa degli scioperi', 'Strike map'));
  const [withNational, setWithNational] = useState(true);

  const list = useMemo(() => {
    if (!region) return strikes;
    return strikes.filter((s) => regionOf(s) === region || (withNational && isNational(s)));
  }, [strikes, region, withNational]);

  return (
    <div className="page">
      <div className="page-intro">
        <h1>{t('Mappa degli scioperi', 'Strike map')}</h1>
        <p>{t('Scegli una regione sulla mappa per vedere gli scioperi che la riguardano.', 'Choose a region on the map to see the strikes that affect it.')}</p>
      </div>

      <div className="map-layout">
        <div className="map-panel">
          <ItalyMap strikes={activeOnly(strikes)} selected={region} onSelect={setRegion} />
          {region && (
            <div className="map-actions">
              <label className="toggle">
                <input type="checkbox" checked={withNational} onChange={(e) => setWithNational(e.target.checked)} />
                <span>{t('Includi gli scioperi nazionali', 'Include nationwide strikes')}</span>
              </label>
              <button type="button" className="text-btn" onClick={() => setRegion(null)}>{t('Mostra tutta Italia', 'Show all of Italy')}</button>
            </div>
          )}
        </div>

        <Board
          title={region || t('Tutta Italia', 'All of Italy')}
          strikes={list}
          loading={loading}
          onOpen={onOpen}
          empty={
            <>
              <FlapText text={t('REGOLARE', 'RUNNING')} tone="ok" />
              <p>{t(`Nessuno sciopero in programma in ${region}.`, `No strikes scheduled in ${region}.`)}</p>
            </>
          }
        />
      </div>
    </div>
  );
}
