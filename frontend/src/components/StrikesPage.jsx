import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Board, { FlapText } from './Board';
import { X } from 'lucide-react';
import { SECTORS, REGIONS, activeOnly, longDate, startOfDay } from '../lib/strikes';
import { usePrefs, isForMe } from '../lib/prefs';

export default function StrikesPage({ strikes, loading, onOpen }) {
  // I filtri vivono nell'indirizzo della pagina: /scioperi?citta=Roma&mezzo=TPL si può condividere
  const [params, setParams] = useSearchParams();
  const place = params.get('citta') || '';
  const sector = params.get('mezzo') || '';
  const query = params.get('q') || '';
  const officialOnly = params.get('ufficiali') === '1';
  const forMe = params.get('perme') === '1';
  const day = params.get('giorno');
  const { prefs, hasPrefs } = usePrefs();

  const setFilter = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };
  const setPlace = (v) => setFilter('citta', v);
  const setSector = (v) => setFilter('mezzo', v);
  const setQuery = (v) => setFilter('q', v);
  const setOfficialOnly = (v) => setFilter('ufficiali', v ? '1' : '');
  const setForMe = (v) => setFilter('perme', v ? '1' : '');
  const setDay = (v) => setFilter('giorno', v);

  const places = useMemo(() => {
    const set = new Set(REGIONS);
    strikes.forEach((s) => {
      if (s.citta && s.citta !== 'Nazionale') set.add(s.citta);
      if (s.provincia) set.add(s.provincia);
    });
    return [...set].sort((a, b) => a.localeCompare(b, 'it'));
  }, [strikes]);

  const presentSectors = SECTORS.filter((s) => strikes.some((x) => x.settore === s.value));

  const dayDate = day ? new Date(`${day}T12:00:00`) : null;

  const filtered = strikes.filter((s) => {
    if (forMe && !isForMe(s, prefs)) return false;
    if (dayDate) {
      const t = dayDate.getTime();
      if (t < startOfDay(s.data_inizio).getTime() || t > startOfDay(s.data_fine).getTime() + 86399999) return false;
    }
    if (place) {
      const where = [s.citta, s.provincia, s.regione].filter(Boolean).join(' ').toLowerCase();
      // Gli scioperi nazionali riguardano anche la località cercata
      if (!where.includes(place.toLowerCase()) && s.citta !== 'Nazionale') return false;
    }
    if (sector && s.settore !== sector) return false;
    if (officialOnly && !s.ufficiale) return false;
    if (query) {
      const text = [s.azienda, s.categoria, s.sindacati, s.descrizione_sintetica].filter(Boolean).join(' ').toLowerCase();
      if (!text.includes(query.toLowerCase())) return false;
    }
    return true;
  });

  const resetAll = () => setParams(new URLSearchParams(), { replace: true });
  const hasFilters = place || sector || query || officialOnly || day || forMe;

  return (
    <div className="page">
      <div className="page-intro">
        <h1>Tutti gli scioperi in programma</h1>
        <p>Cerca la tua città o il mezzo che usi. Gli scioperi nazionali compaiono sempre, perché valgono ovunque.</p>
      </div>

      <form className="filters" onSubmit={(e) => e.preventDefault()} role="search">
        <label className="field">
          <span>Città o regione</span>
          <input
            list="places"
            value={place}
            onChange={(e) => setPlace(e.target.value)}
            placeholder="Milano, Lazio…"
            autoComplete="off"
          />
          <datalist id="places">
            {places.map((p) => <option key={p} value={p} />)}
          </datalist>
        </label>
        <label className="field">
          <span>Azienda o sindacato</span>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ATM, Trenitalia, USB…" />
        </label>
        <div className="toggles">
          <label className="toggle">
            <input type="checkbox" checked={forMe} onChange={(e) => setForMe(e.target.checked)} />
            <span>Solo per me {!hasPrefs && <Link to="/account" className="toggle-hint">(scegli città e mezzi)</Link>}</span>
          </label>
          <label className="toggle">
            <input type="checkbox" checked={officialOnly} onChange={(e) => setOfficialOnly(e.target.checked)} />
            <span>Solo confermati dal Ministero</span>
          </label>
        </div>

        {dayDate && (
          <div className="day-filter">
            <span>Solo {longDate(dayDate.toISOString())}</span>
            <button type="button" onClick={() => setDay('')} aria-label="Togli il filtro sul giorno">
              <X size={15} />
            </button>
          </div>
        )}

        <fieldset className="chips">
          <legend>Mezzo</legend>
          <button type="button" className={`chip ${sector === '' ? 'chip--on' : ''}`} onClick={() => setSector('')} aria-pressed={sector === ''}>
            Tutti
          </button>
          {presentSectors.map((s) => (
            <button
              key={s.value}
              type="button"
              className={`chip ${sector === s.value ? 'chip--on' : ''}`}
              onClick={() => setSector(sector === s.value ? '' : s.value)}
              aria-pressed={sector === s.value}
            >
              {s.label}
            </button>
          ))}
        </fieldset>
      </form>

      <Board
        title={hasFilters ? `${activeOnly(filtered).length} di ${activeOnly(strikes).length} scioperi` : `${activeOnly(strikes).length} scioperi in programma`}
        strikes={filtered}
        loading={loading}
        onOpen={onOpen}
        empty={
          <>
            <FlapText text="NESSUN RISULTATO" />
            <p>
              Nessuno sciopero corrisponde ai filtri.{' '}
              <button type="button" className="text-btn" onClick={resetAll}>Togli tutti i filtri</button>
            </p>
          </>
        }
      />
    </div>
  );
}
