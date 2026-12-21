// Il mio tragitto: l'utente indica da dove a dove si sposta di solito; il sito calcola il percorso
// con i mezzi pubblici e lo confronta con gli scioperi in programma, proponendo un'alternativa.
// Le fermate vicine (riquadro "Vicino a te") diventano suggerimenti per il punto di partenza.
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  TrainFront, TrainFrontTunnel, TramFront, Bus, Ship, CableCar, LocateFixed, MapPin, X, ArrowDownUp,
  Bookmark, Trash2, ShieldCheck, ShieldAlert, ChevronRight, BellRing,
} from 'lucide-react';
import { checkJourney, searchPlaces } from '../services/api';
import { usePrefs } from '../lib/prefs';
import { locale, tr, useLang } from '../lib/i18n';
import { sectorLabel, placeName, timeWindow } from '../lib/strikes';

const KIND_ICONS = { treno: TrainFront, metro: TrainFrontTunnel, tram: TramFront, bus: Bus, nave: Ship, funicolare: CableCar };
const KIND_NAMES = {
  treno: ['Treno', 'Train'], metro: ['Metro', 'Metro'], tram: ['Tram', 'Tram'], bus: ['Bus', 'Bus'],
  nave: ['Traghetto', 'Ferry'], funicolare: ['Funicolare', 'Funicular'],
};
const FAMILY_WITHOUT = {
  treno: ['senza treni', 'without trains'],
  urbano: ['senza bus, tram e metro', 'without buses, trams and metro'],
  nave: ['senza traghetti', 'without ferries'],
};
const MAX_TRIPS = 5;
// Tragitto senza orari: i mezzi scelti si salvano come "mezzi:treno:trenord,bus:atm"
const MODES_PREFIX = 'mezzi:';
const modesParam = (trip) => (trip.percorso?.startsWith(MODES_PREFIX) ? trip.percorso.slice(MODES_PREFIX.length) : undefined);
const modesKey = (list) => list.map((m) => `${m.mezzo}:${m.ente}`).join(',');
/** Soluzione da mostrare: quella scelta dall'utente, la prima, o la stima dei mezzi */
const optionOf = (result, trip) =>
  result.opzioni.find((o) => signature(o) === trip?.percorso) || result.opzioni[0] || result.stima;

const kindName = (k) => tr(...(KIND_NAMES[k] || KIND_NAMES.bus));
const legName = (leg) => `${kindName(leg.mezzo)}${leg.linea ? ` ${leg.linea}` : leg.azienda ? ` ${leg.azienda}` : ''}`;
/** Firma di una soluzione (mezzi, linee, aziende): serve a ritrovare quella scelta dall'utente */
const signature = (option) => option.tratti.map((l) => `${l.mezzo}:${l.linea}:${l.ente}`).join('|');
const shortDay = (iso) => new Date(iso).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' });

function LegChip({ leg }) {
  const Icon = KIND_ICONS[leg.mezzo] || Bus;
  const style = leg.colore ? { background: `#${leg.colore}`, color: `#${leg.colore_testo || 'ffffff'}`, borderColor: 'transparent' } : undefined;
  return (
    <span className="leg-chip" style={style} title={[legName(leg), leg.azienda].filter(Boolean).join(' · ')}>
      <Icon size={14} strokeWidth={2.2} aria-hidden="true" />
      <span>{leg.linea || leg.azienda || kindName(leg.mezzo)}</span>
    </span>
  );
}

function RouteStrip({ option }) {
  return (
    <div className="route-strip">
      <span className="route-legs">
        {option.tratti.map((leg, i) => (
          <span key={i} className="route-leg">
            {i > 0 && <ChevronRight size={13} aria-hidden="true" className="route-sep" />}
            <LegChip leg={leg} />
          </span>
        ))}
      </span>
    </div>
  );
}

/** Campo Da / A con ricerca dei luoghi e suggerimenti (la tua posizione, fermate vicine) */
function PlaceField({ label, value, onChange, suggestions, autoFocus }) {
  const { t } = useLang();
  const id = useId();
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState([]);
  const [active, setActive] = useState(-1);
  const [searching, setSearching] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    // sotto i 2 caratteri si mostrano i suggerimenti, non i risultati
    if (text.trim().length < 2) return undefined;
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      setSearching(true);
      searchPlaces(text.trim(), { signal: ctrl.signal })
        .then((r) => setResults(r))
        .catch(() => {})
        .finally(() => setSearching(false));
    }, 280);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [text]);

  const items = text.trim().length >= 2 ? results : suggestions;

  const pick = (item) => {
    if (item.action) {
      item.action();
    } else {
      onChange({ nome: item.nome, lat: item.lat, lon: item.lon });
    }
    setText('');
    setOpen(false);
    setActive(-1);
  };

  const onKeyDown = (e) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) setOpen(true);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, items.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && open && items[active]) {
      e.preventDefault();
      pick(items[active]);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  if (value) {
    return (
      <div className="place-field place-field--set">
        <span className="place-label">{label}</span>
        <span className="place-value">
          <span title={value.nome}>{value.nome}</span>
          <button
            type="button"
            className="place-clear"
            onClick={() => {
              onChange(null);
              setTimeout(() => inputRef.current?.focus(), 0);
            }}
            aria-label={t(`Cambia: ${label}`, `Change: ${label}`)}
          >
            <X size={15} />
          </button>
        </span>
      </div>
    );
  }

  return (
    <div className="place-field">
      <label className="place-label" htmlFor={`${id}-input`}>{label}</label>
      <input
        ref={inputRef}
        id={`${id}-input`}
        type="text"
        role="combobox"
        aria-expanded={open && items.length > 0}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${id}-opt-${active}` : undefined}
        autoComplete="off"
        autoFocus={autoFocus}
        placeholder={t('Fermata, stazione o indirizzo', 'Stop, station or address')}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={onKeyDown}
      />
      {open && (items.length > 0 || searching) && (
        <ul id={`${id}-list`} role="listbox" className="place-list" aria-label={label}>
          {searching && items.length === 0 && <li className="place-hint">{t('Ricerca…', 'Searching…')}</li>}
          {items.map((item, i) => {
            const Icon = item.icon || (item.tipo === 'fermata' ? KIND_ICONS[item.mezzi?.[0]] || MapPin : MapPin);
            return (
              <li
                key={`${item.nome}-${item.lat}-${i}`}
                id={`${id}-opt-${i}`}
                role="option"
                aria-selected={i === active}
                className={i === active ? 'is-active' : ''}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(item)}
              >
                <Icon size={16} aria-hidden="true" />
                <span className="place-option">
                  <strong>{item.nome}</strong>
                  {item.zona && <small>{item.zona}</small>}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function StrikeHit({ hit, option, strikes, onOpen }) {
  const { t } = useLang();
  const s = hit.sciopero;
  const legs = hit.tratti.map((i) => option.tratti[i]);
  const full = strikes.find((x) => x.id_sciopero === s.id_sciopero);
  // il Ministero a volte mette nel campo azienda la categoria ("PERSONALE AZIENDE..."): in quel caso il luogo
  const who = s.azienda && !/^personale\b/i.test(s.azienda) ? s.azienda : placeName(s.citta);
  const title = s.settore === 'Sciopero Generale'
    ? t('Sciopero generale', 'General strike')
    : s.settore === 'Plurisettoriale'
      ? t('Sciopero in più settori', 'Multi-sector strike')
      : t(`Sciopero ${sectorLabel(s.settore).toLowerCase()}`, `${sectorLabel(s.settore)} strike`);
  const without = hit.famiglie.length === 1 ? FAMILY_WITHOUT[hit.famiglie[0]] : null;

  return (
    <li className={`journey-hit journey-hit--${hit.livello}`}>
      <div className="journey-hit-head">
        <span className="journey-hit-date">{shortDay(s.data_inizio)}</span>
        <span className="journey-hit-time">{timeWindow(s)}</span>
        {!s.ufficiale && <span className="unverified">{t('da verificare', 'unconfirmed')}</span>}
      </div>
      <p className="journey-hit-title">
        <button type="button" className="text-btn" onClick={() => onOpen(full || s)}>
          {title}: {who}
        </button>
      </p>
      <p className="journey-hit-legs">
        {hit.livello === 'coinvolto' ? t('Coinvolge', 'Affects') : t('Può coinvolgere', 'May affect')}{' '}
        <strong>{legs.map(legName).join(', ')}</strong>
      </p>

      {hit.fasce.length > 0 && (
        <div className="journey-hit-slots">
          <span className="slot-label">{t('Garantito', 'Guaranteed')}</span>
          {hit.fasce.map((e) => (
            <span key={e.chiave} className="journey-slot-group" title={e.ente}>
              {e.fasce.map((f) => <span key={f} className="slot">{f}</span>)}
            </span>
          ))}
        </div>
      )}
      {hit.senza_fasce && (
        <p className="journey-hit-note">{t('Proclamato senza fasce di garanzia.', 'Called without guaranteed hours.')}</p>
      )}

      {hit.alternativa ? (
        <div className="journey-alt">
          <span className="journey-alt-label">
            {t('Alternativa', 'Alternative')} {without && tr(...without)}
          </span>
          <RouteStrip option={hit.alternativa} />
        </div>
      ) : (
        without && (
          <p className="journey-hit-note">
            {t(
              'Nessuna alternativa con altri mezzi pubblici: se puoi, viaggia nelle fasce garantite.',
              'No alternative with other public transport: if you can, travel during the guaranteed hours.',
            )}
          </p>
        )
      )}
    </li>
  );
}

/** Mezzi da attivare o togliere quando non c'è un percorso con gli orari */
function ModePicker({ available, selected, onChange }) {
  const { t } = useLang();
  const on = new Set(selected.map((m) => `${m.mezzo}:${m.ente}`));
  // una scelta per mezzo e azienda; se lo stesso mezzo compare con e senza azienda, basta quella con l'azienda
  const choices = available.filter((m) => m.ente || !available.some((n) => n.mezzo === m.mezzo && n.ente));
  const toggle = (m) => {
    const key = `${m.mezzo}:${m.ente}`;
    const next = on.has(key) ? selected.filter((x) => `${x.mezzo}:${x.ente}` !== key) : [...selected, m];
    if (next.length) onChange(next);
  };
  return (
    <fieldset className="mode-picker">
      <legend>{t('Con cosa viaggi?', 'How do you travel?')}</legend>
      <div>
        {choices.map((m) => {
          const Icon = KIND_ICONS[m.mezzo] || Bus;
          const key = `${m.mezzo}:${m.ente}`;
          return (
            <button key={key} type="button" className={`mode-chip ${on.has(key) ? 'is-on' : ''}`} aria-pressed={on.has(key)} onClick={() => toggle(m)}>
              <Icon size={15} aria-hidden="true" />
              {kindName(m.mezzo)}{m.azienda && <small>{m.azienda}</small>}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

function JourneyResult({ result, chosen, setChosen, strikes, onOpen, onModes }) {
  const { t } = useLang();
  const options = result.opzioni;
  const estimate = !options.length ? result.stima : null;
  if (!options.length && !estimate) {
    return (
      <p className="journey-empty">
        {t(
          'Non abbiamo trovato un percorso né fermate vicino a questi punti. Prova con una fermata o una stazione.',
          'We could not find a route or any stops near these points. Try a stop or a station.',
        )}
      </p>
    );
  }
  const option = estimate || options[Math.min(chosen, options.length - 1)];
  const hits = option.scioperi;

  const first = hits[0]?.sciopero;
  const verdict = hits.length === 0 ? (
    <div className="journey-verdict journey-verdict--ok" role="status">
      <ShieldCheck size={26} aria-hidden="true" />
      <div>
        <strong>{t('Via libera', 'All clear')}</strong>
        <span>
          {t(
            `Nessuno sciopero in programma sul tuo tragitto nei prossimi ${result.orizzonte_giorni} giorni.`,
            `No scheduled strike on your journey in the next ${result.orizzonte_giorni} days.`,
          )}
        </span>
      </div>
    </div>
  ) : (
    <div className="journey-verdict journey-verdict--warn" role="status">
      <ShieldAlert size={26} aria-hidden="true" />
      <div>
        <strong>
          {hits.length === 1
            ? t('1 sciopero sul tuo tragitto', '1 strike on your journey')
            : t(`${hits.length} scioperi sul tuo tragitto`, `${hits.length} strikes on your journey`)}
        </strong>
        <span>{t(`Il prossimo: ${shortDay(first.data_inizio)}`, `Next one: ${shortDay(first.data_inizio)}`)}</span>
      </div>
    </div>
  );

  return (
    <div className="journey-result">
      {verdict}

      <div className="journey-checked">
        {options.length > 1 && (
          <fieldset className="journey-options">
            <legend>{t('Abbiamo controllato questi mezzi. Quali usi di solito?', 'We checked this transport. Which do you usually take?')}</legend>
            {options.map((o, i) => (
              <label key={signature(o)} className={`journey-option ${i === chosen ? 'is-on' : ''}`}>
                <input type="radio" name="journey-option" checked={i === chosen} onChange={() => setChosen(i)} />
                <RouteStrip option={o} />
                <span className={`journey-option-count ${o.scioperi.length ? '' : 'is-zero'}`}>
                  {o.scioperi.length === 0
                    ? t('nessuno sciopero', 'no strikes')
                    : o.scioperi.length === 1
                      ? t('1 sciopero', '1 strike')
                      : t(`${o.scioperi.length} scioperi`, `${o.scioperi.length} strikes`)}
                </span>
              </label>
            ))}
          </fieldset>
        )}
        {options.length === 1 && (
          <>
            <p className="journey-checked-label">{t('Mezzi controllati', 'Transport checked')}</p>
            <RouteStrip option={option} />
          </>
        )}
        {estimate && (
          <>
            <p className="journey-note">
              {t(
                'Per questa tratta mancano gli orari, quindi controlliamo i mezzi che passano da partenza e arrivo. Correggili se serve.',
                'This route has no timetable, so we check the transport serving your start and destination. Adjust it if needed.',
              )}
            </p>
            <ModePicker available={result.mezzi_disponibili} selected={estimate.tratti.map((l) => ({ mezzo: l.mezzo, ente: l.ente, azienda: l.azienda }))} onChange={onModes} />
          </>
        )}
      </div>

      {hits.length > 0 && (
        <ol className="journey-hits">
          {hits.map((h) => (
            <StrikeHit key={h.sciopero.id_sciopero} hit={h} option={option} strikes={strikes} onOpen={onOpen} />
          ))}
        </ol>
      )}
      {!estimate && <p className="fine-print">
        {t(
          `I mezzi sono ricavati dagli orari di un giorno feriale tipo (Transitous) e servono solo a capire quali scioperi ti riguardano: per gli orari di oggi usa l’app dell’azienda. “Può coinvolgere” vuol dire che lo sciopero riguarda tutto il settore: controlla l’avviso dell’azienda.`,
          `Transport is worked out from a typical weekday timetable (Transitous) and only tells us which strikes concern you: for today’s times use the operator’s app. “May affect” means the strike covers the whole sector: check the operator’s notice.`,
        )}
      </p>}
    </div>
  );
}

/** Stato di un tragitto salvato: lo controlla in background quando compare */
function useTripStatus(trips) {
  const [statuses, setStatuses] = useState({});
  const key = trips.map((tp) => `${tp.da.lat},${tp.da.lon}>${tp.a.lat},${tp.a.lon}@${tp.ora}`).join(';');
  useEffect(() => {
    let alive = true;
    (async () => {
      for (const trip of trips) {
        const k = `${trip.da.lat},${trip.da.lon}>${trip.a.lat},${trip.a.lon}@${trip.ora}`;
        try {
          const result = await checkJourney({ ...trip, mezzi: modesParam(trip) });
          if (!alive) return;
          const option = optionOf(result, trip);
          setStatuses((st) => ({ ...st, [k]: { result, hits: option ? option.scioperi : [] } }));
        } catch {
          if (alive) setStatuses((st) => ({ ...st, [k]: { error: true } }));
        }
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return statuses;
}

export default function JourneyPanel({ strikes, onOpen, nearbyStops, position, pickedOrigin, onRequestLocation }) {
  const { t, lang } = useLang();
  const { prefs, setPrefs } = usePrefs();
  const trips = useMemo(() => prefs.tragitti || [], [prefs.tragitti]);
  const statuses = useTripStatus(trips);

  const [from, setFrom] = useState(null);
  const [to, setTo] = useState(null);
  const [ora, setOra] = useState('08:00');
  const [state, setState] = useState({ status: 'idle' }); // idle | loading | ready | error
  const [chosen, setChosen] = useState(0);
  const [editing, setEditing] = useState(trips.length === 0);
  const [name, setName] = useState('');
  const [savedIndex, setSavedIndex] = useState(-1);

  // "Parti da qui" dal riquadro delle fermate vicine
  useEffect(() => {
    if (!pickedOrigin) return;
    setFrom({ nome: pickedOrigin.name, lat: pickedOrigin.lat, lon: pickedOrigin.lon });
    setEditing(true);
    setState({ status: 'idle' });
  }, [pickedOrigin]);

  const fromSuggestions = useMemo(() => {
    const list = [];
    if (position) {
      list.push({ nome: t('La mia posizione', 'My location'), lat: position.lat, lon: position.lon, icon: LocateFixed,
        zona: [position.luogo?.citta, position.luogo?.regione].filter(Boolean).join(', ') });
    } else if (onRequestLocation) {
      list.push({ nome: t('Usa la mia posizione', 'Use my location'), icon: LocateFixed, action: onRequestLocation,
        zona: t('e vedi le fermate vicine', 'and see the stops near you') });
    }
    const stops = (nearbyStops || [])
      .flatMap((g) => g.stops.map((s) => ({ ...s, mode: g.mode })))
      .sort((a, b) => a.distance_km - b.distance_km);
    const seen = new Set();
    for (const s of stops) {
      if (seen.has(s.name) || list.length >= 6) continue;
      seen.add(s.name);
      list.push({ nome: s.name, lat: s.lat, lon: s.lon, icon: KIND_ICONS[s.mode] || MapPin,
        zona: t(`Vicino a te · ${s.distance_km.toFixed(1)} km`, `Near you · ${s.distance_km.toFixed(1)} km`) });
    }
    return list;
  }, [position, nearbyStops, onRequestLocation, t]);

  const toSuggestions = useMemo(() => {
    const places = [];
    const seen = new Set();
    for (const tp of trips) {
      for (const p of [tp.a, tp.da]) {
        if (!seen.has(p.nome)) {
          seen.add(p.nome);
          places.push({ ...p, icon: Bookmark, zona: t('Dai tuoi tragitti', 'From your journeys') });
        }
      }
    }
    return places.slice(0, 5);
  }, [trips, t]);

  // Dopo aver scelto "Usa la mia posizione" la posizione diventa la partenza
  const wantedLocation = useRef(false);
  useEffect(() => {
    if (wantedLocation.current && position && !from) {
      setFrom({ nome: t('La mia posizione', 'My location'), lat: position.lat, lon: position.lon });
      wantedLocation.current = false;
    }
  }, [position, from, t]);

  const run = useCallback(async (trip) => {
    setState({ status: 'loading' });
    try {
      const result = await checkJourney({ ...trip, mezzi: modesParam(trip) });
      const idx = Math.max(0, result.opzioni.findIndex((o) => signature(o) === trip.percorso));
      setChosen(idx);
      setState({ status: 'ready', result, trip });
    } catch (err) {
      setState({ status: 'error', error: err.message });
    }
  }, []);

  // la lingua cambia i testi delle fasce: si ricalcola il tragitto aperto
  useEffect(() => {
    if (state.trip) run(state.trip);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]);

  const submit = (e) => {
    e.preventDefault();
    if (!from || !to) return;
    setSavedIndex(-1);
    setName(`${from.nome.split(',')[0]} → ${to.nome.split(',')[0]}`.slice(0, 40));
    run({ da: from, a: to, ora });
  };

  const openTrip = (trip, i) => {
    setFrom(trip.da);
    setTo(trip.a);
    setOra(trip.ora);
    setEditing(false);
    setSavedIndex(i);
    run(trip);
  };

  const saveTrip = () => {
    const option = state.result?.opzioni[chosen];
    const estimate = !option && state.result?.stima;
    const percorso = option ? signature(option) : estimate ? MODES_PREFIX + modesKey(estimate.tratti) : null;
    const trip = { nome: name.trim() || `${from.nome} → ${to.nome}`.slice(0, 40), da: from, a: to, ora, percorso };
    const next = savedIndex >= 0 ? trips.map((tp, i) => (i === savedIndex ? trip : tp)) : [...trips, trip].slice(-MAX_TRIPS);
    setPrefs({ ...prefs, tragitti: next });
    setSavedIndex(savedIndex >= 0 ? savedIndex : next.length - 1);
  };

  const removeTrip = (i) => {
    setPrefs({ ...prefs, tragitti: trips.filter((_, j) => j !== i) });
    if (savedIndex === i) {
      setSavedIndex(-1);
      setState({ status: 'idle' });
    }
  };

  // scegliendo un'altra soluzione su un tragitto salvato, si ricorda quella
  const pickOption = (i) => {
    setChosen(i);
    if (savedIndex >= 0 && state.result?.opzioni[i]) {
      const sig = signature(state.result.opzioni[i]);
      setPrefs({ ...prefs, tragitti: trips.map((tp, j) => (j === savedIndex ? { ...tp, percorso: sig } : tp)) });
    }
  };

  // mezzi corretti a mano (tratta senza orari): si ricontrolla e, se il tragitto è salvato, si ricorda
  const changeModes = (list) => {
    const percorso = MODES_PREFIX + modesKey(list);
    const trip = { ...(state.trip || { da: from, a: to, ora }), percorso };
    if (savedIndex >= 0) setPrefs({ ...prefs, tragitti: trips.map((tp, j) => (j === savedIndex ? { ...tp, percorso } : tp)) });
    run(trip);
  };

  const swap = () => {
    setFrom(to);
    setTo(from);
    setState({ status: 'idle' });
  };

  return (
    <section className="side-panel journey" aria-labelledby="journey-title">
      <header className="side-head">
        <h2 id="journey-title">
          <BellRing size={18} aria-hidden="true" className="journey-title-icon" />
          {t('Scioperi sul mio tragitto', 'Strikes on my commute')}
        </h2>
        {!editing && (
          <button type="button" className="text-btn" onClick={() => { setEditing(true); setState({ status: 'idle' }); setSavedIndex(-1); setFrom(null); setTo(null); }}>
            {t('Nuovo', 'New')}
          </button>
        )}
      </header>

      {trips.length > 0 && (
        <ul className="trip-list" aria-label={t('Tragitti salvati', 'Saved journeys')}>
          {trips.map((trip, i) => {
            const k = `${trip.da.lat},${trip.da.lon}>${trip.a.lat},${trip.a.lon}@${trip.ora}`;
            const st = statuses[k];
            const next = st?.hits?.[0];
            return (
              <li key={k} className={i === savedIndex ? 'is-open' : ''}>
                <button type="button" className="trip-open" onClick={() => openTrip(trip, i)}>
                  <span className="trip-name">{trip.nome}</span>
                  <span className="trip-meta">{t(`ore ${trip.ora}`, `at ${trip.ora}`)}</span>
                  <span className={`trip-status ${!st ? '' : next ? 'trip-status--warn' : st.error ? '' : 'trip-status--ok'}`}>
                    {!st
                      ? t('Controllo…', 'Checking…')
                      : st.error
                        ? t('Non disponibile', 'Unavailable')
                        : next
                          ? t(`Sciopero ${shortDay(next.sciopero.data_inizio)}`, `Strike ${shortDay(next.sciopero.data_inizio)}`)
                          : t('Nessuno sciopero in vista', 'No strikes ahead')}
                  </span>
                </button>
                <button type="button" className="icon-btn icon-btn--small" onClick={() => removeTrip(i)} aria-label={t(`Elimina ${trip.nome}`, `Delete ${trip.nome}`)}>
                  <Trash2 size={14} />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {editing && (
        <form className="journey-form" onSubmit={submit}>
          {state.status === 'idle' && (
            <p className="journey-intro">
              {t(
                'Non è un navigatore: indica lo spostamento che fai di solito e ti avvisiamo se uno sciopero lo blocca.',
                'Not a route planner: enter the journey you usually make and we warn you if a strike stops it.',
              )}
            </p>
          )}
          <div className="journey-places">
            {/* partenza e arrivo uniti da una linea, come nelle app di mappe */}
            <div className="journey-rail" aria-hidden="true">
              <span className="rail-start" />
              <span className="rail-line" />
              <span className="rail-end" />
            </div>
            <div className="journey-fields">
              <PlaceField label={t('Di solito parto da', 'I usually leave from')} value={from} onChange={setFrom}
                suggestions={fromSuggestions.map((s) => (s.action ? { ...s, action: () => { wantedLocation.current = true; s.action(); } } : s))} />
              <PlaceField label={t('Per andare a', 'To go to')} value={to} onChange={setTo} suggestions={toSuggestions} />
            </div>
            <button type="button" className="journey-swap" onClick={swap} aria-label={t('Inverti partenza e arrivo', 'Swap start and destination')} title={t('Inverti partenza e arrivo', 'Swap start and destination')} disabled={!from && !to}>
              <ArrowDownUp size={16} />
            </button>
          </div>
          <div className="journey-submit">
            <label className="journey-time">
              <span>{t('Di solito alle', 'Usually at')}</span>
              <input type="time" value={ora} onChange={(e) => setOra(e.target.value || '08:00')} required />
            </label>
            <button type="submit" className="btn btn--primary" disabled={!from || !to || state.status === 'loading'}>
              <ShieldCheck size={16} aria-hidden="true" /> {t('Controlla scioperi', 'Check strikes')}
            </button>
          </div>
        </form>
      )}

      {state.status === 'loading' && <p className="journey-loading" aria-live="polite">{t('Cerco gli scioperi sul tuo tragitto…', 'Looking for strikes on your journey…')}</p>}
      {state.status === 'error' && <p className="nearby-warning" role="alert">{state.error}</p>}

      {state.status === 'ready' && (
        <>
          {!editing && <p className="journey-route-name"><strong>{from?.nome}</strong> → <strong>{to?.nome}</strong> · {t(`ore ${ora}`, `at ${ora}`)}</p>}
          <JourneyResult result={state.result} chosen={chosen} setChosen={pickOption} strikes={strikes} onOpen={onOpen} onModes={changeModes} />
          {savedIndex < 0 && (state.result.opzioni.length > 0 || state.result.stima) && (
            <div className="journey-save">
              <label>
                <span>{t('Nome del tragitto', 'Journey name')}</span>
                <input type="text" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
              </label>
              <button type="button" className="btn" onClick={saveTrip} disabled={trips.length >= MAX_TRIPS}>
                <Bookmark size={15} aria-hidden="true" /> {t('Salva tragitto', 'Save journey')}
              </button>
              {trips.length >= MAX_TRIPS && (
                <p className="fine-print">{t(`Puoi salvare fino a ${MAX_TRIPS} tragitti.`, `You can save up to ${MAX_TRIPS} journeys.`)}</p>
              )}
            </div>
          )}
          {savedIndex >= 0 && (
            <p className="fine-print">
              {t('Tragitto salvato: ogni volta che apri il sito ti diciamo se arriva uno sciopero.', 'Journey saved: every time you open the site we tell you if a strike is coming.')}
            </p>
          )}
        </>
      )}
    </section>
  );
}
