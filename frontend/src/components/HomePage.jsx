import { useMemo, useState } from 'react';
import Board, { FlapText } from './Board';
import ItalyMap from './ItalyMap';
import { christmasTruce, longDate, regionOf, isNational } from '../lib/strikes';

function StatusLine({ strikes }) {
  const live = strikes.filter((s) => s.stato === 'in_corso');
  const truce = christmasTruce();
  if (live.length > 0) {
    return (
      <p className="status-line status-line--live">
        <span className="live-dot" aria-hidden="true" />
        {live.length === 1 ? 'C’è uno sciopero in corso adesso.' : `Ci sono ${live.length} scioperi in corso adesso.`}
      </p>
    );
  }
  if (truce) {
    return (
      <p className="status-line status-line--ok">
        Tregua natalizia: fino al {longDate(truce.end.toISOString())} gli scioperi nei trasporti passeggeri non sono ammessi.
      </p>
    );
  }
  return <p className="status-line status-line--ok">Nessuno sciopero in corso: la circolazione è regolare.</p>;
}

export default function HomePage({ strikes, loading, error, onOpen, goTo }) {
  const [region, setRegion] = useState(null);
  const next = strikes.slice(0, 10);

  const regional = useMemo(
    () => (region ? strikes.filter((s) => regionOf(s) === region || isNational(s)) : []),
    [strikes, region],
  );

  return (
    <div className="page page-home">
      <StatusLine strikes={strikes} />

      <Board
        title="Prossimi scioperi"
        subtitle="Dal Ministero delle Infrastrutture e dei Trasporti e dalle aziende di trasporto"
        strikes={next}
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
              <p>Non ci sono scioperi in programma nelle prossime settimane.</p>
            </>
          )
        }
        footer={
          strikes.length > next.length && (
            <button type="button" className="text-btn" onClick={() => goTo('scioperi')}>
              Vedi tutti i {strikes.length} scioperi in programma
            </button>
          )
        }
      />

      <section className="home-map" aria-labelledby="home-map-title">
        <div className="home-map-text">
          <h2 id="home-map-title">Dove si sciopera</h2>
          <p>
            Ogni regione è colorata in base agli scioperi locali in programma. Tocca una regione per vedere
            cosa la riguarda, compresi gli scioperi nazionali.
          </p>
          {region ? (
            <ul className="mini-list">
              {regional.slice(0, 6).map((s) => (
                <li key={s.id_sciopero}>
                  <button type="button" onClick={() => onOpen(s)}>
                    <span className="mini-date">{new Date(s.data_inizio).toLocaleDateString('it-IT', { day: '2-digit', month: 'short' })}</span>
                    <span className="mini-what">{s.azienda || s.descrizione_sintetica}</span>
                    <span className="mini-where">{s.citta}</span>
                  </button>
                </li>
              ))}
              {regional.length > 6 && (
                <li>
                  <button type="button" className="text-btn" onClick={() => goTo('mappa', region)}>
                    Altri {regional.length - 6} in {region}
                  </button>
                </li>
              )}
              {regional.length === 0 && <li className="mini-empty">Nessuno sciopero in programma in {region}.</li>}
            </ul>
          ) : (
            <button type="button" className="text-btn" onClick={() => goTo('mappa')}>
              Apri la mappa completa
            </button>
          )}
        </div>
        <ItalyMap strikes={strikes} selected={region} onSelect={setRegion} />
      </section>
    </div>
  );
}
