import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Board, { FlapText } from './Board';
import { X } from 'lucide-react';
import { REGIONS, activeOnly, longDate, sectors, startOfDay } from '../lib/strikes';
import { useLang } from '../lib/i18n';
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
  const { t } = useLang();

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

  const presentSectors = sectors().filter((s) => strikes.some((x) => x.settore === s.value));

  const dayDate = day ? new Date(`${day}T12:00:00`) : null;

  const filtered = strikes.filter((s) => {
    if (forMe && !isForMe(s, prefs)) return false;
    if (dayDate) {
      const when = dayDate.getTime();
      if (when < startOfDay(s.data_inizio).getTime() || when > startOfDay(s.data_fine).getTime() + 86399999) return false;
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
        <h1>{t('Tutti gli scioperi in programma', 'All scheduled strikes')}</h1>
        <p>{t('Cerca la tua città o il mezzo che usi. Gli scioperi nazionali compaiono sempre, perché valgono ovunque.', 'Search for your city or the transport you use. Nationwide strikes always appear, because they apply everywhere.')}</p>
      </div>

      <form className="filters" onSubmit={(e) => e.preventDefault()} role="search">
        <label className="field">
          <span>{t('Città o regione', 'City or region')}</span>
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
          <span>{t('Azienda o sindacato', 'Operator or union')}</span>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ATM, Trenitalia, USB…" />
        </label>
        <div className="toggles">
          <label className="toggle">
            <input type="checkbox" checked={forMe} onChange={(e) => setForMe(e.target.checked)} />
            <span>{t('Solo per me', 'Only for me')} {!hasPrefs && <Link to="/account" className="toggle-hint">{t('(scegli città e mezzi)', '(choose cities and transport)')}</Link>}</span>
          </label>
          <label className="toggle">
            <input type="checkbox" checked={officialOnly} onChange={(e) => setOfficialOnly(e.target.checked)} />
            <span>{t('Solo confermati dal Ministero', 'Only confirmed by the Ministry')}</span>
          </label>
        </div>

        {dayDate && (
          <div className="day-filter">
            <span>{t('Solo', 'Only')} {longDate(dayDate.toISOString())}</span>
            <button type="button" onClick={() => setDay('')} aria-label={t('Togli il filtro sul giorno', 'Remove the day filter')}>
              <X size={15} />
            </button>
          </div>
        )}

        <fieldset className="chips">
          <legend>{t('Mezzo', 'Transport')}</legend>
          <button type="button" className={`chip ${sector === '' ? 'chip--on' : ''}`} onClick={() => setSector('')} aria-pressed={sector === ''}>
            {t('Tutti', 'All')}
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
        title={hasFilters
          ? t(`${activeOnly(filtered).length} di ${activeOnly(strikes).length} scioperi`, `${activeOnly(filtered).length} of ${activeOnly(strikes).length} strikes`)
          : t(`${activeOnly(strikes).length} scioperi in programma`, `${activeOnly(strikes).length} scheduled strikes`)}
        strikes={filtered}
        loading={loading}
        onOpen={onOpen}
        empty={
          <>
            <FlapText text={t('NESSUN RISULTATO', 'NO RESULTS')} />
            <p>
              {t('Nessuno sciopero corrisponde ai filtri.', 'No strikes match your filters.')}{' '}
              <button type="button" className="text-btn" onClick={resetAll}>{t('Togli tutti i filtri', 'Clear all filters')}</button>
            </p>
          </>
        }
      />
    </div>
  );
}
