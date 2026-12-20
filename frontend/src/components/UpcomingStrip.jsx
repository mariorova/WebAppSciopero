import { useMemo } from 'react';
import { startOfDay } from '../lib/strikes';
import { locale, tr } from '../lib/i18n';

const DAYS = 56; // 8 settimane
const monthName = (d) => d.toLocaleDateString(locale(), { month: 'long' });
const dayMonth = (d) => d.toLocaleDateString(locale(), { day: 'numeric', month: 'long' });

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
        <h2 id="strip-title">{tr('Le prossime 8 settimane', 'The next 8 weeks')}</h2>
        <p>
          {busiest.count > 0
            ? tr(
              `Il giorno più difficile è ${dayMonth(busiest.date)}, con ${busiest.count} scioperi.`,
              `The busiest day is ${dayMonth(busiest.date)}, with ${busiest.count} ${busiest.count === 1 ? 'strike' : 'strikes'}.`,
            )
            : tr('Nessuno sciopero in programma nelle prossime 8 settimane.', 'No strikes scheduled in the next 8 weeks.')}
          {' '}{tr('Tocca un giorno per vedere i suoi scioperi.', 'Tap a day to see its strikes.')}
        </p>
      </div>

      <div className="strip-scroll">
        <ol className="strip-days">
          {days.map((d, i) => {
            const weekend = d.date.getDay() === 0 || d.date.getDay() === 6;
            const firstOfMonth = d.date.getDate() === 1 || i === 0;
            const count = d.count
              ? `${d.count} ${d.count === 1 ? tr('sciopero', 'strike') : tr('scioperi', 'strikes')}`
              : tr('nessuno sciopero', 'no strikes');
            const label = `${dayMonth(d.date)}: ${count}${inTruce(d.date) ? tr(', tregua natalizia', ', Christmas truce') : ''}`;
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
                {firstOfMonth && <span className="strip-month">{i === 0 ? tr('oggi', 'today') : monthName(d.date)}</span>}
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
          <i aria-hidden="true" /> {tr('Tregua natalizia: scioperi nei trasporti passeggeri non ammessi', 'Christmas truce: no strikes allowed in passenger transport')}
        </p>
      )}
    </section>
  );
}
