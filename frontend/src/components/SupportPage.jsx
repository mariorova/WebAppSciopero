import { useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { Send, TriangleAlert, CalendarX, MonitorSmartphone, Lightbulb, ChevronDown } from 'lucide-react';
import { getSourcesStatus, sendReport } from '../services/api';
import { usePageTitle } from '../lib/prefs';
import { locale, tr, useLang } from '../lib/i18n';

// I testi sono funzioni: si leggono nella lingua attiva ogni volta che la pagina si disegna
const sections = () => [
  { id: 'domande', label: tr('Domande frequenti', 'Questions') },
  { id: 'stato', label: tr('Stato delle fonti', 'Source status') },
  { id: 'scrivici', label: tr('Scrivici', 'Contact us') },
];

const topics = () => [
  { key: 'errore', label: tr('Errore in uno sciopero', 'Error in a strike'), Icon: TriangleAlert,
    hint: tr('Data, orario, città o azienda sbagliati', 'Wrong date, time, city or operator') },
  { key: 'mancante', label: tr('Manca uno sciopero', 'A strike is missing'), Icon: CalendarX,
    hint: tr('Hai visto un avviso che qui non c’è', 'You saw a notice that is not here') },
  { key: 'sito', label: tr('Problema con il sito', 'Problem with the site'), Icon: MonitorSmartphone,
    hint: tr('Pagine, account, calendario, fermate', 'Pages, account, calendar, stops') },
  { key: 'idea', label: tr('Suggerimento', 'Suggestion'), Icon: Lightbulb,
    hint: tr('Una città, un’azienda o una funzione da aggiungere', 'A city, operator or feature to add') },
];

const placeholders = () => ({
  errore: tr('Cosa non è corretto? Se puoi, indica dove hai trovato l’informazione giusta.', 'What is wrong? If you can, tell us where you found the correct information.'),
  mancante: tr('Quale sciopero manca? Data, città, mezzo e il link all’avviso dell’azienda.', 'Which strike is missing? Date, city, transport and a link to the operator’s notice.'),
  sito: tr('Cosa stavi facendo e cosa è successo? Indica anche telefono o computer e browser.', 'What were you doing and what happened? Tell us your phone or computer and browser too.'),
  idea: tr('Raccontaci la tua idea.', 'Tell us your idea.'),
});

const faqGroups = () => [
  {
    title: tr('Dati e fonti', 'Data and sources'),
    items: [
      [tr('Da dove arrivano gli scioperi?', 'Where does the strike data come from?'),
        tr('Ogni due ore leggiamo l’elenco ufficiale del Ministero dei Trasporti, dove ogni sciopero nei trasporti va comunicato in anticipo. Poi lo confrontiamo con gli avvisi di Trenitalia, Trenord, ATM, Roma Mobilità (rete ATAC), GTT e ANM.',
          'Every two hours we read the Italian Ministry of Transport’s official list, where every transport strike must be notified in advance. Then we check it against notices from Trenitalia, Trenord, ATM, Roma Mobilità (ATAC network), GTT and ANM.')],
      [tr('Cosa vuol dire “da verificare”?', 'What does “unconfirmed” mean?'),
        tr('Un’azienda di trasporto ha annunciato uno sciopero che non compare ancora nell’elenco del Ministero. Di solito arriva poco dopo; nel frattempo controlla il sito dell’azienda.',
          'A transport operator has announced a strike that is not yet on the Ministry’s list. It usually appears soon after; meanwhile, check the operator’s website.')],
      [tr('Cosa vuol dire “Revocato”?', 'What does “Cancelled” mean?'),
        tr('Il Ministero segna lo sciopero come revocato, sospeso o rinviato: i mezzi dovrebbero funzionare regolarmente. Resta sul tabellone fino alla sua data, così chi l’aveva visto sa che non ci sarà.',
          'The Ministry lists the strike as called off, suspended or postponed: services should run normally. It stays on the board until its date, so anyone who saw it knows it will not happen.')],
      [tr('Le fasce garantite sono sicure?', 'Are the guaranteed hours certain?'),
        tr('Sono le fasce abituali di ogni azienda. Alcuni scioperi sono proclamati senza fasce e nei giorni festivi possono cambiare: la scheda lo segnala e rimanda all’avviso ufficiale, che fa sempre fede.',
          'They are each operator’s usual hours. Some strikes are called without guaranteed hours, and on holidays they may change: the strike’s page says so and links to the official notice, which always prevails.')],
    ],
  },
  {
    title: tr('Usare il sito', 'Using the site'),
    items: [
      [tr('Come vedo solo gli scioperi che mi riguardano?', 'How do I see only the strikes that affect me?'),
        tr(
          <>Scegli le tue città e i tuoi mezzi nelle <Link to="/account">preferenze</Link>: sul tabellone comparirà il filtro “Per me”. In <Link to="/scioperi">Tutti gli scioperi</Link> puoi anche cercare per città, mezzo o azienda.</>,
          <>Choose your cities and transport in your <Link to="/account">preferences</Link>: the board will show a “For me” filter. In <Link to="/scioperi">All strikes</Link> you can also search by city, transport or operator.</>,
        )],
      [tr('Come ricevo gli scioperi sul telefono?', 'How do I get strikes on my phone?'),
        tr(
          <>Nelle <Link to="/account">preferenze</Link> trovi il calendario da abbonare con Google Calendar, iPhone o Outlook: si aggiorna da solo e non serve un account. Per un solo sciopero usa “Aggiungi al calendario” sulla sua scheda.</>,
          <>In your <Link to="/account">preferences</Link> you can subscribe to a calendar in Google Calendar, iPhone or Outlook: it updates by itself and needs no account. For a single strike, use “Add to calendar” on its page.</>,
        )],
      [tr('Cosa succede alla mia posizione quando cerco le fermate vicine?', 'What happens to my location when I look for nearby stops?'),
        tr('La chiediamo solo se premi il pulsante. Serve a cercare le fermate entro 10 km: la arrotondiamo a circa 100 metri prima di usarla e non la colleghiamo a te o al tuo account.',
          'We only ask for it if you press the button. It is used to find stops within 10 km: we round it to about 100 metres before using it and do not link it to you or your account.')],
      [tr('Dove trovo i miei diritti se salta il viaggio?', 'Where can I find my rights if my journey is cancelled?'),
        tr(
          <>Nella <Link to="/guida#diritti">Guida</Link>: rimborsi e indennizzi per treni, aerei, mezzi urbani e traghetti, con i link per fare richiesta.</>,
          <>In the <Link to="/guida#diritti">Guide</Link>: refunds and compensation for trains, flights, city transport and ferries, with links to make a claim.</>,
        )],
    ],
  },
  {
    title: tr('Account', 'Account'),
    items: [
      [tr('Serve un account?', 'Do I need an account?'),
        tr('No: tabellone, schede, calendario e preferenze funzionano senza. Con un account le preferenze valgono su tutti i tuoi dispositivi e puoi confermare gli avvisi da verificare.',
          'No: the board, strike pages, calendar and preferences all work without one. With an account your preferences follow you on every device and you can confirm unconfirmed notices.')],
      [tr('Come elimino il mio account?', 'How do I delete my account?'),
        tr(
          <>Dalle <Link to="/account">preferenze</Link>, con il pulsante “Elimina account”: cancelliamo subito l’account e le preferenze salvate.</>,
          <>From your <Link to="/account">preferences</Link>, with the “Delete account” button: we immediately delete the account and its saved preferences.</>,
        )],
      [tr('ScioperiFacili è gratuito?', 'Is ScioperiFacili free?'),
        tr('Sì, tutto il sito è gratuito.', 'Yes, the whole site is free.')],
    ],
  },
];

const SOURCE_NAMES = {
  mit: ['Ministero dei Trasporti', 'Ministry of Transport'],
  roma: 'Roma Mobilità (ATAC)',
  gtt: 'GTT Torino',
  trenitalia: 'Trenitalia',
  atm: 'ATM Milano',
  trenord: 'Trenord',
  anm: 'ANM Napoli',
};

function when(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleString(locale(), { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
}

function SourcesStatus() {
  const [state, setState] = useState({ loading: true });

  useEffect(() => {
    let alive = true;
    getSourcesStatus()
      .then((data) => alive && setState({ data }))
      .catch(() => alive && setState({ error: true }));
    return () => {
      alive = false;
    };
  }, []);

  if (state.loading) return <p className="guide-lead">{tr('Controllo delle fonti in corso…', 'Checking the sources…')}</p>;
  if (state.error || !state.data?.ultimo_giro) {
    return <p className="guide-lead">{tr('Lo stato delle fonti non è disponibile in questo momento. Riprova tra qualche minuto.', 'Source status is not available right now. Try again in a few minutes.')}</p>;
  }

  const { ultimo_giro: last, riepilogo: summary = [] } = state.data;
  const problems = summary.filter((s) => !s.ok).map((s) => s.chiave);

  return (
    <div className="status-panel">
      <div className="status-panel-head">
        <span className={`status-dot ${problems.length ? 'status-dot--warn' : 'status-dot--ok'}`} aria-hidden="true" />
        <div>
          <p className="status-panel-title">
            {problems.length
              ? problems.length === 1 ? tr('1 fonte da controllare', '1 source needs checking') : tr(`${problems.length} fonti da controllare`, `${problems.length} sources need checking`)
              : tr('Tutte le fonti rispondono', 'All sources are responding')}
          </p>
          <p className="status-panel-sub">{tr('Ultimo aggiornamento:', 'Last updated:')} {when(last)}</p>
        </div>
      </div>
      <ul className="status-sources">
        {summary.map(({ chiave: k, nome, ok }) => {
          const bad = !ok;
          return (
            <li key={k} className={bad ? 'is-bad' : ''}>
              <span className="status-source-name">{Array.isArray(SOURCE_NAMES[k]) ? tr(...SOURCE_NAMES[k]) : SOURCE_NAMES[k] || nome}</span>
              <span className="status-source-state">{bad ? tr('Da controllare', 'Needs checking') : tr('Attiva', 'Working')}</span>
            </li>
          );
        })}
      </ul>
      <p className="status-panel-foot">
        {tr(
          'Se una fonte è da controllare, gli scioperi ufficiali restano aggiornati dal Ministero: possono mancare solo le conferme di quell’azienda.',
          'If a source needs checking, official strikes are still updated from the Ministry: only that operator’s confirmations may be missing.',
        )}
      </p>
    </div>
  );
}

function ContactForm() {
  const [params] = useSearchParams();
  const strikeId = params.get('sciopero');
  const TOPICS = topics();
  const PLACEHOLDERS = placeholders();
  const [topic, setTopic] = useState(TOPICS.some((x) => x.key === params.get('tema')) ? params.get('tema') : 'errore');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [state, setState] = useState({ status: 'idle', text: '' });

  const submit = async (e) => {
    e.preventDefault();
    setState({ status: 'sending', text: '' });
    const label = TOPICS.find((x) => x.key === topic).label;
    const header = [`[${label}]`, strikeId && `Sciopero n. ${strikeId}`].filter(Boolean).join(' ');
    try {
      await sendReport({ name, email, message: `${header}\n\n${message}` });
      setState({
        status: 'sent',
        text: tr(
          `Grazie ${name.split(' ')[0]}, abbiamo ricevuto il tuo messaggio. Ti risponderemo a ${email}.`,
          `Thanks ${name.split(' ')[0]}, we have received your message. We will reply to ${email}.`,
        ),
      });
      setMessage('');
    } catch (err) {
      setState({ status: 'error', text: err.message || tr('Invio non riuscito. Riprova tra qualche minuto.', 'Sending failed. Try again in a few minutes.') });
    }
  };

  return (
    <div className="contact">
      <form className="contact-form" onSubmit={submit}>
        <fieldset className="topic-picker">
          <legend>{tr('Di cosa si tratta?', 'What is it about?')}</legend>
          <div>
            {TOPICS.map(({ key, label, Icon, hint }) => (
              <label key={key} className={`topic ${topic === key ? 'is-on' : ''}`}>
                <input type="radio" name="topic" value={key} checked={topic === key} onChange={() => setTopic(key)} />
                <Icon size={20} aria-hidden="true" />
                <span>
                  <strong>{label}</strong>
                  <small>{hint}</small>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        {strikeId && topic === 'errore' && (
          <p className="contact-ref">
            {tr('Segnalazione sullo', 'Report about')}{' '}
            <Link to={`/sciopero/${strikeId}`}>{tr(`sciopero n. ${strikeId}`, `strike no. ${strikeId}`)}</Link>
            {tr(': lo alleghiamo al messaggio.', ': we attach it to your message.')}
          </p>
        )}

        <div className="contact-row">
          <label className="field">
            <span>{tr('Nome', 'Name')}</span>
            <input type="text" required maxLength={120} autoComplete="given-name" value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="field">
            <span>{tr('Email per la risposta', 'Email for our reply')}</span>
            <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
        </div>
        <label className="field">
          <span>{tr('Messaggio', 'Message')}</span>
          <textarea required minLength={5} maxLength={4000} rows={6} placeholder={PLACEHOLDERS[topic]} value={message} onChange={(e) => setMessage(e.target.value)} />
        </label>

        <div className="contact-submit">
          <button type="submit" className="btn btn--primary" disabled={state.status === 'sending'}>
            <Send size={16} aria-hidden="true" /> {state.status === 'sending' ? tr('Invio in corso…', 'Sending…') : tr('Invia messaggio', 'Send message')}
          </button>
          {state.text && (
            <p role="status" className={state.status === 'error' ? 'form-error' : 'form-ok'}>{state.text}</p>
          )}
        </div>
      </form>

      <aside className="contact-aside" aria-label={tr('Cosa succede dopo l’invio', 'What happens next')}>
        <h3>{tr('Cosa succede dopo', 'What happens next')}</h3>
        <ol>
          <li>{tr('Leggiamo ogni messaggio. Le segnalazioni di errori negli scioperi hanno la precedenza.', 'We read every message. Reports of errors in strikes come first.')}</li>
          <li>{tr('Se un dato è sbagliato, lo controlliamo sulla fonte ufficiale e lo correggiamo.', 'If something is wrong, we check it against the official source and fix it.')}</li>
          <li>{tr('Ti rispondiamo all’email che hai indicato, che usiamo solo per questo.', 'We reply to the email you gave us, which we use for nothing else.')}</li>
        </ol>
        <p>
          {tr(
            'Per un rimborso o un reclamo su un viaggio devi scrivere all’azienda di trasporto: trovi come fare nella',
            'For a refund or a complaint about a journey you need to write to the transport operator: see how in the',
          )}{' '}
          <Link to="/guida#reclami">{tr('Guida', 'Guide')}</Link>.
        </p>
      </aside>
    </div>
  );
}

export default function SupportPage() {
  const { t } = useLang();
  usePageTitle(t('Supporto', 'Help'));
  const SECTIONS = sections();
  const { hash, search } = useLocation();

  useEffect(() => {
    if (!hash) return;
    const timer = setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' }), 50);
    return () => clearTimeout(timer);
  }, [hash, search]);

  const goToForm = () => document.getElementById('scrivici')?.scrollIntoView({ block: 'start' });

  return (
    <div className="page page-guide page-support">
      <header className="guide-hero">
        <div className="guide-hero-text">
          <h1>{t('Supporto', 'Help')}</h1>
          <p>
            {t(
              'Risposte alle domande più comuni, lo stato delle fonti in questo momento e un modulo per segnalarci errori o scioperi mancanti.',
              'Answers to common questions, the current status of our sources and a form to report errors or missing strikes.',
            )}
          </p>
        </div>
        <div className="guide-hero-modes support-hero-actions">
          <p>{t('Hai trovato un problema?', 'Found a problem?')}</p>
          <div>
            <button type="button" onClick={goToForm}>
              <TriangleAlert size={22} aria-hidden="true" />
              <span>{t('Segnala un errore', 'Report an error')}</span>
            </button>
            <Link to="/guida#diritti" className="hero-link">
              <Lightbulb size={22} aria-hidden="true" />
              <span>{t('Rimborsi e diritti', 'Refunds and rights')}</span>
            </Link>
          </div>
        </div>
      </header>

      <div className="guide-layout">
        <nav className="guide-nav" aria-label={t('In questa pagina', 'On this page')}>
          <p className="guide-nav-title">{t('In questa pagina', 'On this page')}</p>
          <ol>
            {SECTIONS.map((s) => (
              <li key={s.id}><a href={`#${s.id}`}>{s.label}</a></li>
            ))}
          </ol>
        </nav>

        <div className="guide-content">
          <section id="domande" className="guide-section" aria-labelledby="h-domande">
            <h2 id="h-domande">{t('Domande frequenti', 'Frequently asked questions')}</h2>
            <div className="faq-groups">
              {faqGroups().map((group) => (
                <div key={group.title} className="faq-group">
                  <h3>{group.title}</h3>
                  {group.items.map(([q, a]) => (
                    <details key={q} className="faq">
                      <summary>
                        <span>{q}</span>
                        <ChevronDown size={18} aria-hidden="true" />
                      </summary>
                      <p>{a}</p>
                    </details>
                  ))}
                </div>
              ))}
            </div>
          </section>

          <section id="stato" className="guide-section" aria-labelledby="h-stato">
            <h2 id="h-stato">{t('Stato delle fonti', 'Source status')}</h2>
            <p className="guide-lead">{t('Le fonti che il sito ha letto nell’ultimo aggiornamento, ogni due ore.', 'The sources the site read in its latest update, every two hours.')}</p>
            <SourcesStatus />
          </section>

          <section id="scrivici" className="guide-section" aria-labelledby="h-scrivici">
            <h2 id="h-scrivici">{t('Scrivici', 'Contact us')}</h2>
            <ContactForm />
          </section>
        </div>
      </div>
    </div>
  );
}
