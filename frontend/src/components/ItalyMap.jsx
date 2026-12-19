import { useMemo, useState } from 'react';
import italy from '../data/italy-regions.json';
import { regionOf, isNational } from '../lib/strikes';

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
      <svg viewBox={italy.viewBox} role="group" aria-label="Mappa degli scioperi per regione">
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
              aria-label={`${name}: ${n} ${n === 1 ? 'sciopero' : 'scioperi'}`}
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
              {counts[shown] || 0} {counts[shown] === 1 ? 'sciopero locale' : 'scioperi locali'}
              {nationalCount > 0 && ` + ${nationalCount} nazionali`}
            </span>
          </>
        ) : (
          <>
            <strong>Tutta Italia</strong>
            <span>{nationalCount} {nationalCount === 1 ? 'sciopero nazionale' : 'scioperi nazionali'} valgono ovunque</span>
          </>
        )}
      </div>

      <div className="map-legend" aria-hidden="true">
        <span>Meno</span>
        {[1, 2, 3, 4].map((l) => <i key={l} className={`swatch region--l${l}`} />)}
        <span>Più scioperi</span>
      </div>
    </div>
  );
}
