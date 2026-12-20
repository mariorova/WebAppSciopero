import { useMemo, useState } from 'react';
import italy from '../data/italy-regions.json';
import { regionOf, isNational } from '../lib/strikes';
import { tr } from '../lib/i18n';

/**
 * Mappa delle regioni colorate in base al numero di scioperi in programma.
 * Confini regionali: openpolis/geojson-italy (CC BY 4.0), semplificati.
 */
export default function ItalyMap({ strikes, selected, onSelect }) {
  const [hover, setHover] = useState(null);

  const counts = useMemo(() => {
    const c = {};
    for (const s of strikes) {
      const r = regionOf(s);
      if (r) c[r] = (c[r] || 0) + 1;
    }
    return c;
  }, [strikes]);

  const nationalCount = strikes.filter(isNational).length;
  const max = Math.max(1, ...Object.values(counts));
  const level = (n) => (n ? Math.min(4, Math.ceil((n / max) * 4)) : 0);
  const shown = hover || selected;

  return (
    <div className="italy-map">
      <svg viewBox={italy.viewBox} role="group" aria-label={tr('Mappa degli scioperi per regione', 'Map of strikes by region')}>
        {Object.entries(italy.regions).map(([name, r]) => {
          const n = counts[name] || 0;
          return (
            <path
              key={name}
              d={r.d}
              className={`region region--l${level(n)} ${selected === name ? 'region--selected' : ''}`}
              tabIndex={0}
              role="button"
              aria-pressed={selected === name}
              aria-label={`${name}: ${n} ${n === 1 ? tr('sciopero', 'strike') : tr('scioperi', 'strikes')}`}
              onMouseEnter={() => setHover(name)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(name)}
              onBlur={() => setHover(null)}
              onClick={() => onSelect(selected === name ? null : name)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelect(selected === name ? null : name);
                }
              }}
            />
          );
        })}
        {Object.entries(italy.regions).map(([name, r]) =>
          counts[name] ? (
            <text key={name} x={r.cx} y={r.cy} className="region-count" aria-hidden="true">
              {counts[name]}
            </text>
          ) : null,
        )}
      </svg>

      <div className="map-readout" aria-live="polite">
        {shown ? (
          <>
            <strong>{shown}</strong>
            <span>
              {counts[shown] || 0} {counts[shown] === 1 ? tr('sciopero locale', 'local strike') : tr('scioperi locali', 'local strikes')}
              {nationalCount > 0 && tr(` + ${nationalCount} nazionali`, ` + ${nationalCount} nationwide`)}
            </span>
          </>
        ) : (
          <>
            <strong>{tr('Tutta Italia', 'All of Italy')}</strong>
            <span>
              {nationalCount === 1
                ? tr('1 sciopero nazionale vale ovunque', '1 nationwide strike applies everywhere')
                : tr(`${nationalCount} scioperi nazionali valgono ovunque`, `${nationalCount} nationwide strikes apply everywhere`)}
            </span>
          </>
        )}
      </div>

      <div className="map-legend" aria-hidden="true">
        <span>{tr('Meno', 'Fewer')}</span>
        {[1, 2, 3, 4].map((l) => <i key={l} className={`swatch region--l${l}`} />)}
        <span>{tr('Più scioperi', 'More strikes')}</span>
      </div>
    </div>
  );
}
