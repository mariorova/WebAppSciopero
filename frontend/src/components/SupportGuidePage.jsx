import { useEffect } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ExternalLink } from 'lucide-react';
import { usePageTitle } from '../lib/prefs';
import { useLang } from '../lib/i18n';
import { GUIDE } from './guideContent';

/*
 * Guida per i giorni di sciopero: cosa fare, rimborsi e diritti per mezzo, reclami, regole.
 *
 * Le regole sono una sintesi verificata a dicembre 2026 su:
 * - Trenitalia, pagina "I rimborsi" e "Assistenza e diritti in viaggio"
 * - Regolamento (UE) 2021/782, art. 19 par. 10 (gli scioperi del personale ferroviario non esonerano dall'indennizzo)
 * - ENAC e Your Europe per il trasporto aereo; Corte di giustizia UE, cause C-28/20 (SAS) e C-613/20 (Eurowings)
 * - Regolamenti (UE) 181/2011 (autobus) e 1177/2010 (navi)
 * - Autorità di regolazione dei trasporti (reclami e conciliazioni)
 * Quando cambia una regola, si aggiorna solo l'oggetto RIGHTS qui sotto.
 */

function SourceLinks({ items }) {
  return (
    <ul className="guide-sources">
      {items.map(([label, href]) => (
        <li key={href}>
          <a href={href} target="_blank" rel="noreferrer">
            {label} <ExternalLink size={13} aria-hidden="true" />
          </a>
        </li>
      ))}
    </ul>
  );
}

function RightsPanel({ C }) {
  const { MODES, RIGHTS, UI } = C;
  const [params, setParams] = useSearchParams();
  const active = MODES.some((m) => m.key === params.get('mezzo')) ? params.get('mezzo') : 'treni';
  const data = RIGHTS[active];
  const pick = (key) => {
    const next = new URLSearchParams(params);
    next.set('mezzo', key);
    setParams(next, { replace: true, preventScrollReset: true });
  };
  const onKey = (e, index) => {
    const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    const next = MODES[(index + dir + MODES.length) % MODES.length];
    pick(next.key);
    document.getElementById(`tab-${next.key}`)?.focus();
  };

  return (
    <div className="rights">
      <div className="rights-tabs" role="tablist" aria-label={UI.tabsLabel}>
        {MODES.map(({ key, label, Icon }, i) => (
          <button
            key={key}
            id={`tab-${key}`}
            type="button"
            role="tab"
            aria-selected={active === key}
            aria-controls="rights-panel"
            tabIndex={active === key ? 0 : -1}
            className={active === key ? 'is-on' : ''}
            onClick={() => pick(key)}
            onKeyDown={(e) => onKey(e, i)}
          >
            <Icon size={18} aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>

      <div id="rights-panel" role="tabpanel" aria-labelledby={`tab-${active}`} className="rights-panel">
        <div className="rights-head" aria-hidden="true">
          <span>{UI.colIf}</span>
          <span>{UI.colRight}</span>
        </div>
        <dl className="rights-rows">
          {data.rows.map(([situation, right]) => (
            <div key={situation} className="rights-row">
              <dt>{situation}</dt>
              <dd>{right}</dd>
            </div>
          ))}
        </dl>
        {active === 'aerei' && (
          <div className="compensation" aria-label={UI.compLabel}>
            {UI.comp.map(([amount, distance]) => (
              <div key={amount}><strong>{amount}</strong><span>{distance}</span></div>
            ))}
          </div>
        )}
        <div className="rights-how">
          <h3>{UI.howTitle}</h3>
          <p>{data.how}</p>
          <SourceLinks items={data.sources} />
        </div>
      </div>
    </div>
  );
}

export default function SupportGuidePage() {
  const { lang } = useLang();
  const C = GUIDE[lang];
  const { UI, SECTIONS, STEPS, MODES, COMPLAINT, RULES, OFFICIAL_LINKS, UPDATED } = C;
  usePageTitle(UI.pageTitle);
  const { hash, search } = useLocation();
  const navigate = useNavigate();

  // I link "/guida?mezzo=treni#diritti" (dalla scheda di uno sciopero) portano alla sezione giusta
  useEffect(() => {
    if (!hash) return;
    // dopo il primo disegno della pagina (il cambio pagina riporta in cima)
    const timer = setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' }), 50);
    return () => clearTimeout(timer);
  }, [hash, search]);

  return (
    <div className="page page-guide">
      <header className="guide-hero">
        <div className="guide-hero-text">
          <h1>{UI.heroTitle}</h1>
          <p>{UI.heroText}</p>
        </div>
        <div className="guide-hero-modes" role="group" aria-label={UI.heroModesLabel}>
          <p>{UI.heroModes}</p>
          <div>
            {MODES.map(({ key, label, Icon }) => (
              <button key={key} type="button" onClick={() => { navigate(`/guida?mezzo=${key}#diritti`); document.getElementById('diritti')?.scrollIntoView({ block: 'start' }); }}>
                <Icon size={22} aria-hidden="true" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>
      </header>

      <div className="guide-layout">
        <nav className="guide-nav" aria-label={UI.navTitle}>
          <p className="guide-nav-title">{UI.navTitle}</p>
          <ol>
            {SECTIONS.map((s) => (
              <li key={s.id}><a href={`#${s.id}`}>{s.label}</a></li>
            ))}
          </ol>
        </nav>

        <div className="guide-content">
          <section id="cosa-fare" className="guide-section" aria-labelledby="h-cosa-fare">
            <h2 id="h-cosa-fare">{UI.whatToDo}</h2>
            <ol className="guide-steps">
              {STEPS.map((step) => (
                <li key={step.when} className="guide-step">
                  <p className="guide-step-when">{step.when}</p>
                  <h3>{step.title}</h3>
                  <ul>
                    {step.items.map((item, i) => <li key={i}>{item}</li>)}
                  </ul>
                </li>
              ))}
            </ol>
          </section>

          <section id="diritti" className="guide-section" aria-labelledby="h-diritti">
            <h2 id="h-diritti">{UI.rights}</h2>
            <p className="guide-lead">{UI.rightsLead}</p>
            <RightsPanel C={C} />
            <p className="guide-note">{UI.rightsNote(UPDATED)}</p>
          </section>

          <section id="reclami" className="guide-section" aria-labelledby="h-reclami">
            <h2 id="h-reclami">{UI.complaints}</h2>
            <ol className="guide-escalation">
              {COMPLAINT.map((c) => (
                <li key={c.title}>
                  <h3>{c.title}</h3>
                  <p>{c.text}</p>
                </li>
              ))}
            </ol>
          </section>

          <section id="regole" className="guide-section" aria-labelledby="h-regole">
            <h2 id="h-regole">{UI.rules}</h2>
            <div className="guide-rules">
              {RULES.map((r) => (
                <div key={r.title} className="guide-rule">
                  <h3>{r.title}</h3>
                  <p>{r.text}</p>
                </div>
              ))}
            </div>
          </section>

          <section id="link" className="guide-section" aria-labelledby="h-link">
            <h2 id="h-link">{UI.links}</h2>
            <ul className="guide-links">
              {OFFICIAL_LINKS.map(([title, who, href]) => (
                <li key={href}>
                  <a href={href} target="_blank" rel="noreferrer">
                    <span>
                      <strong>{title}</strong>
                      <small>{who}</small>
                    </span>
                    <ExternalLink size={16} aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ul>
            <p className="guide-note">{UI.dataNote}</p>
          </section>
        </div>
      </div>
    </div>
  );
}
