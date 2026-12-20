import { useMemo } from 'react';
import { startOfDay } from '../lib/strikes';

const DAYS = 56; // 8 settimane
const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];

const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Tregua natalizia: dal 17 dicembre al 7 gennaio */
const inTruce = (d) => (d.getMonth() === 11 && d.getDate() >= 17) || (d.getMonth() === 0 && d.getDate() <= 7);

/**
 * Fascia "orario" delle prossime 8 settimane: un'asticella per giorno,
 * alta in proporzione agli scioperi che iniziano o sono in corso quel giorno.
 */
export default function UpcomingStrip({ strikes, onPickDay }) {
  const days = useMemo(() => {
    const today = startOfDay(new Date());
    const list = [];
    for (let i = 0; i < DAYS; i++) {
      const d = new Date(today);
      d.setDate(today.getDate() + i);
      list.push({ date: d, key: dayKey(d), count: 0 });
    }
    const byKey = Object.fromEntries(list.map((x) => [x.key, x]));
    for (const s of strikes) {
      const start = startOfDay(s.data_inizio);
      const end = startOfDay(s.data_fine);
      for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
        const hit = byKey[dayKey(d)];
        if (hit) hit.count += 1;
      }
    }
    return list;
  }, [strikes]);

  const max = Math.max(1, ...days.map((d) => d.count));
  const busiest = days.reduce((a, b) => (b.count > a.count ? b : a), days[0]);
  const hasTruce = days.some((d) => inTruce(d.date));

  return (
    <section className="strip" aria-labelledby="strip-title">
      <div className="strip-head">
        <h2 id="strip-title">Le prossime 8 settimane</h2>
        <p>
          {busiest.count > 0
            ? `Il giorno più difficile è ${busiest.date.getDate()} ${MESI[busiest.date.getMonth()]}, con ${busiest.count} scioperi.`
            : 'Nessuno sciopero in programma nelle prossime 8 settimane.'}
          {' '}Tocca un giorno per vedere i suoi scioperi.
        </p>
      </div>

      <div className="strip-scroll">
        <ol className="strip-days">
          {days.map((d, i) => {
            const weekend = d.date.getDay() === 0 || d.date.getDay() === 6;
            const firstOfMonth = d.date.getDate() === 1 || i === 0;
            const label = `${d.date.getDate()} ${MESI[d.date.getMonth()]}: ${d.count ? `${d.count} ${d.count === 1 ? 'sciopero' : 'scioperi'}` : 'nessuno sciopero'}${inTruce(d.date) ? ', tregua natalizia' : ''}`;
            return (
              <li
                key={d.key}
                className={[
                  'strip-day',
                  weekend && 'strip-day--weekend',
                  inTruce(d.date) && 'strip-day--truce',
                  i === 0 && 'strip-day--today',
                ].filter(Boolean).join(' ')}
              >
                {firstOfMonth && <span className="strip-month">{i === 0 ? 'oggi' : MESI[d.date.getMonth()]}</span>}
                <button
                  type="button"
                  disabled={!d.count}
                  onClick={() => onPickDay(d.key)}
                  aria-label={label}
                  title={label}
                >
                  <span className="strip-bar" style={{ '--h': d.count ? 0.18 + (d.count / max) * 0.82 : 0 }} />
                </button>
                <span className="strip-num" aria-hidden="true">{d.date.getDate()}</span>
              </li>
            );
          })}
        </ol>
      </div>

      {hasTruce && (
        <p className="strip-legend">
          <i aria-hidden="true" /> Tregua natalizia: scioperi nei trasporti passeggeri non ammessi
        </p>
      )}
    </section>
  );
}
