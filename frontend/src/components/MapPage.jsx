import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Board, { FlapText } from './Board';
import ItalyMap from './ItalyMap';
import { activeOnly, regionOf, isNational } from '../lib/strikes';
import { usePageTitle } from '../lib/prefs';

export default function MapPage({ strikes, loading, onOpen }) {
  // La regione scelta è nell'indirizzo: /mappa/Campania
  const { regione } = useParams();
  const navigate = useNavigate();
  const region = regione ? decodeURIComponent(regione) : null;
  const setRegion = (r) => navigate(r ? `/mappa/${encodeURIComponent(r)}` : '/mappa', { replace: true });
  usePageTitle(region ? `Scioperi in ${region}` : 'Mappa degli scioperi');
  const [withNational, setWithNational] = useState(true);

  const list = useMemo(() => {
    if (!region) return strikes;
    return strikes.filter((s) => regionOf(s) === region || (withNational && isNational(s)));
  }, [strikes, region, withNational]);

  return (
    <div className="page">
      <div className="page-intro">
        <h1>Mappa degli scioperi</h1>
        <p>Scegli una regione sulla mappa per vedere gli scioperi che la riguardano.</p>
      </div>

      <div className="map-layout">
        <div className="map-panel">
          <ItalyMap strikes={activeOnly(strikes)} selected={region} onSelect={setRegion} />
          {region && (
            <div className="map-actions">
              <label className="toggle">
                <input type="checkbox" checked={withNational} onChange={(e) => setWithNational(e.target.checked)} />
                <span>Includi gli scioperi nazionali</span>
              </label>
              <button type="button" className="text-btn" onClick={() => setRegion(null)}>Mostra tutta Italia</button>
            </div>
          )}
        </div>

        <Board
          title={region || 'Tutta Italia'}
          strikes={list}
          loading={loading}
          onOpen={onOpen}
          empty={
            <>
              <FlapText text="REGOLARE" tone="ok" />
              <p>Nessuno sciopero in programma in {region}.</p>
            </>
          }
        />
      </div>
    </div>
  );
}
