// Contenuti della Guida nelle due lingue. Le regole sono verificate a dicembre 2026:
// - Trenitalia, pagine "I rimborsi" e "Assistenza e diritti in viaggio"
// - Regolamento (UE) 2021/782, art. 19 par. 10 (gli scioperi del personale ferroviario non esonerano dall'indennizzo)
// - ENAC e Your Europe per il trasporto aereo; Corte di giustizia UE, cause C-28/20 (SAS) e C-613/20 (Eurowings)
// - Regolamenti (UE) 181/2011 (autobus) e 1177/2010 (navi)
// - Autorità di regolazione dei trasporti (reclami e conciliazioni)
// Quando cambia una regola, va aggiornata in tutte e due le lingue.
import { Link } from 'react-router-dom';
import { TrainFront, Plane, Bus, Ship } from 'lucide-react';

const IT = {
  UPDATED: 'dicembre 2026',

  SECTIONS: [
  { id: 'cosa-fare', label: 'Cosa fare' },
  { id: 'diritti', label: 'Rimborsi e diritti' },
  { id: 'reclami', label: 'Se non ti rimborsano' },
  { id: 'regole', label: 'Come funzionano gli scioperi' },
  { id: 'link', label: 'Link ufficiali' },
],

  STEPS: [
  {
    when: 'Appena viene proclamato',
    title: 'Scoprilo in tempo',
    items: [
      <>Gli scioperi nei trasporti vanno annunciati con almeno 10 giorni di anticipo: compaiono sul <Link to="/">tabellone</Link> appena il Ministero li pubblica.</>,
      <>Scegli le tue città e i tuoi mezzi nelle <Link to="/account">preferenze</Link> e abbonati al calendario: gli scioperi nuovi arrivano da soli sul telefono.</>,
      <>Hai un biglietto del treno? Da questo momento puoi già rinunciare e avere il rimborso integrale.</>,
    ],
  },
  {
    when: 'Il giorno prima',
    title: 'Organizza il viaggio',
    items: [
      <>Apri la scheda dello sciopero: trovi le fasce in cui bus, metro, treni e voli funzionano comunque.</>,
      <>Per treni e aerei non basta la fascia: controlla che il tuo treno o il tuo volo sia nell’elenco dei garantiti.</>,
      <>Gli scioperi a volte vengono revocati all’ultimo: sul tabellone li vedi con l’etichetta Revocato.</>,
    ],
  },
  {
    when: 'Durante e dopo',
    title: 'Chiedi quello che ti spetta',
    items: [
      <>La scheda dello sciopero raccoglie gli avvisi delle aziende, per esempio quali linee della metro sono chiuse.</>,
      <>Conserva biglietti, ricevute di taxi, pasti e hotel: servono per rimborsi e indennizzi.</>,
      <>Chiedi il rimborso all’azienda con cui hai viaggiato: sotto trovi come fare per ogni mezzo.</>,
    ],
  },
],

  MODES: [
  { key: 'treni', label: 'Treni', Icon: TrainFront },
  { key: 'aerei', label: 'Aerei', Icon: Plane },
  { key: 'mezzi', label: 'Bus, tram e metro', Icon: Bus },
  { key: 'traghetti', label: 'Traghetti', Icon: Ship },
],

  RIGHTS: {
  treni: {
    rows: [
      ['Decidi di non partire perché c’è sciopero',
        'Rimborso integrale del biglietto, senza trattenute, dall’annuncio dello sciopero fino alla partenza del treno prenotato.'],
      ['Il treno è cancellato o è previsto un ritardo di oltre 60 minuti',
        'Scegli tra il rimborso integrale e un viaggio alternativo. Se salta l’andata, ti rimborsano anche il ritorno comprato insieme.'],
      ['Viaggi comunque e arrivi in ritardo',
        'Indennizzo del 25% del prezzo con un ritardo da 60 a 119 minuti, del 50% da 120 minuti in su. Lo sciopero del personale della ferrovia non esonera l’azienda dall’indennizzo.'],
      ['Hai un biglietto Italo per un treno non garantito',
        'Puoi spostarti senza costi su un treno garantito con il cambio online di Italo. Se il treno è cancellato o ritarda di oltre 60 minuti, hai diritto al rimborso integrale.'],
      ['Hai un abbonamento',
        'Il rimborso è previsto per i biglietti singoli. Per abbonamenti e carnet valgono le condizioni di trasporto dell’azienda, che di solito non rimborsano il singolo giorno.'],
    ],
    how: 'Trenitalia: dall’app, dal modulo sul sito, in biglietteria, in chat o al call center, entro 12 mesi. Per i ritardi puoi usare anche il modulo comune europeo. Italo: dal sito, dall’app o con il servizio clienti.',
    sources: [
      ['Rimborsi Trenitalia', 'https://www.trenitalia.com/it/informazioni/la-guida-del-viaggiatore/i-rimborsi.html'],
      ['Treni garantiti Trenitalia', 'https://www.trenitalia.com/it/informazioni/treni-garantiti-incasodisciopero.html'],
      ['Diritti dei passeggeri ferroviari (UE)', 'https://europa.eu/youreurope/citizens/travel/passenger-rights/rail/index_it.htm'],
    ],
  },
  aerei: {
    rows: [
      ['Il volo è cancellato, per qualsiasi motivo',
        'Scegli tra il rimborso del biglietto e un volo alternativo. Mentre aspetti, la compagnia ti deve pasti, bevande e, se serve, l’hotel.'],
      ['Sciopera il personale della compagnia (piloti, assistenti di volo)',
        'Ti spetta anche la compensazione di 250, 400 o 600 euro, secondo la distanza: per la Corte di giustizia UE questo sciopero non è una circostanza eccezionale.'],
      ['Sciopera personale esterno (controllori di volo, aeroporto)',
        'Rimborso o volo alternativo e assistenza sì; la compensazione in denaro di solito no, perché la causa non dipende dalla compagnia.'],
      ['La compagnia ti avvisa almeno 14 giorni prima',
        'La compensazione non spetta, ma puoi sempre scegliere tra rimborso e volo alternativo.'],
      ['Il volo parte in una fascia protetta',
        'I voli in partenza tra le 7 e le 10 e tra le 18 e le 21 devono partire, come quelli nell’elenco dei voli garantiti ENAC.'],
    ],
    how: 'Scrivi alla compagnia aerea con il codice di prenotazione e le ricevute. Se non risponde o rifiuta, puoi fare reclamo all’ENAC o chiedere la conciliazione gratuita (vedi sotto).',
    sources: [
      ['Cancellazione del volo (ENAC)', 'https://www.enac.gov.it/passeggeri/diritti-dei-passeggeri/cancellazione-del-volo/'],
      ['Voli garantiti (ENAC)', 'https://www.enac.gov.it/passeggeri/voli-garantiti-in-caso-di-sciopero'],
      ['Diritti dei passeggeri aerei (UE)', 'https://europa.eu/youreurope/citizens/travel/passenger-rights/air/index_it.htm'],
    ],
  },
  mezzi: {
    rows: [
      ['Il bus o la metro non passano',
        'Non c’è una regola nazionale di rimborso per i mezzi urbani: dipende dalla carta dei servizi della tua azienda, e spesso non è previsto un rimborso per il giorno di sciopero.'],
      ['Devi spostarti comunque',
        'Usa le fasce garantite: le trovi sulla scheda di ogni sciopero, azienda per azienda. Con alcune aziende, come GTT a Torino, le corse partite entro la fascia arrivano a destinazione.'],
      ['Viaggi in autobus su una linea lunga (oltre 250 km)',
        'Se la corsa è cancellata o parte con più di 2 ore di ritardo, scegli tra rimborso e viaggio alternativo (regolamento UE sui passeggeri in autobus).'],
    ],
    how: 'Per i mezzi urbani rivolgiti all’azienda: le regole sono nella sua carta dei servizi. Per gli autobus a lunga percorrenza scrivi alla compagnia e, se non risponde, all’Autorità dei trasporti.',
    sources: [
      ['Diritti dei passeggeri in autobus (UE)', 'https://europa.eu/youreurope/citizens/travel/passenger-rights/bus-and-coach/index_it.htm'],
    ],
  },
  traghetti: {
    rows: [
      ['La partenza è cancellata o ritarda di oltre 90 minuti',
        'Scegli tra il rimborso del biglietto e un viaggio alternativo senza costi. Durante l’attesa la compagnia ti deve pasti e bevande e, se serve, l’alloggio.'],
    ],
    how: 'Scrivi alla compagnia di navigazione; se non risponde o rifiuta, puoi rivolgerti all’Autorità dei trasporti.',
    sources: [
      ['Diritti dei passeggeri via mare (UE)', 'https://europa.eu/youreurope/citizens/travel/passenger-rights/ship/index_it.htm'],
    ],
  },
},

  COMPLAINT: [
  {
    title: 'Reclamo all’azienda',
    text: 'Scrivi a chi ti ha venduto il viaggio, allegando biglietto e ricevute. Per i treni hai 3 mesi di tempo; di norma l’azienda risponde entro 30 giorni.',
  },
  {
    title: 'Conciliazione gratuita',
    text: 'Se dopo 30 giorni non hai risposta, o la risposta non ti convince, chiedi la conciliazione all’Autorità di regolazione dei trasporti: è online con SPID o CIE e vale per treno, nave, autobus e aereo.',
  },
  {
    title: 'Segnalazione all’autorità',
    text: 'Puoi anche segnalare la violazione dei tuoi diritti: all’Autorità dei trasporti per treni, autobus e navi, all’ENAC per gli aerei.',
  },
],

  RULES: [
  {
    title: 'Preavviso',
    text: 'Uno sciopero nei trasporti va proclamato almeno 10 giorni prima e finisce nell’elenco del Ministero dei Trasporti. Da lì lo prende ScioperiFacili.',
  },
  {
    title: 'Fasce di garanzia',
    text: 'In alcune ore il servizio deve funzionare comunque. Cambiano da azienda ad azienda e tra giorni feriali e festivi: le trovi sulla scheda di ogni sciopero.',
  },
  {
    title: 'Periodi senza scioperi',
    text: 'In alcuni periodi dell’anno gli scioperi nei trasporti passeggeri non sono ammessi, come le feste di Natale: dal 17 dicembre al 7 gennaio.',
  },
  {
    title: 'Revoche e rinvii',
    text: 'Un sindacato può revocare o rinviare uno sciopero anche all’ultimo momento. Il tabellone lo segna come revocato e il calendario lo mostra annullato.',
  },
],

  OFFICIAL_LINKS: [
  ['Elenco ufficiale degli scioperi', 'Ministero delle Infrastrutture e dei Trasporti', 'https://scioperi.mit.gov.it/scioperi'],
  ['Treni garantiti in caso di sciopero', 'Trenitalia', 'https://www.trenitalia.com/it/informazioni/treni-garantiti-incasodisciopero.html'],
  ['Voli garantiti in caso di sciopero', 'ENAC', 'https://www.enac.gov.it/passeggeri/voli-garantiti-in-caso-di-sciopero'],
  ['Reclami e conciliazioni', 'Autorità di regolazione dei trasporti', 'https://www.autorita-trasporti.it'],
  ['Diritti dei passeggeri nell’UE', 'Your Europe, Commissione europea', 'https://europa.eu/youreurope/citizens/travel/passenger-rights/index_it.htm'],
  ['Italo Informa', 'Italo', 'https://www.italotreno.com'],
],

  UI: {
    pageTitle: 'Guida: cosa fare, rimborsi e diritti',
    heroTitle: 'Guida per i giorni di sciopero',
    heroText: 'Cosa fare quando viene annunciato uno sciopero, quando hai diritto a un rimborso e come ottenerlo, per treni, aerei, mezzi urbani e traghetti.',
    heroModes: 'Con cosa viaggi?',
    heroModesLabel: 'Vai ai diritti per mezzo',
    navTitle: 'In questa guida',
    whatToDo: 'Cosa fare quando c’è uno sciopero',
    rights: 'Rimborsi e diritti',
    rightsLead: 'Scegli il mezzo: per ogni situazione trovi cosa ti spetta. Le regole valgono per i viaggi in Italia e nell’Unione europea.',
    rightsNote: (updated) => `Sintesi delle regole in vigore a ${updated}, non è una consulenza legale. Per il tuo caso fanno fede le condizioni di trasporto dell’azienda e i regolamenti europei indicati nelle fonti.`,
    complaints: 'Se non ti rimborsano',
    rules: 'Come funzionano gli scioperi',
    links: 'Link ufficiali',
    dataNote: 'ScioperiFacili prende gli scioperi dall’elenco ufficiale del Ministero dei Trasporti e li confronta con gli avvisi di Trenitalia, Trenord, ATM, Roma Mobilità, GTT e ANM. Quando un avviso non trova riscontro nel Ministero, lo sciopero compare come da verificare.',
    tabsLabel: 'Mezzo di trasporto',
    colIf: 'Se',
    colRight: 'Hai diritto a',
    howTitle: 'Come chiederlo',
    compLabel: 'Compensazione per volo cancellato, secondo la distanza',
    comp: [['250 €', 'fino a 1.500 km'], ['400 €', 'da 1.500 a 3.500 km, e tutti i voli nell’UE oltre 1.500 km'], ['600 €', 'oltre 3.500 km, fuori dall’UE']],
  },
};

const EN = {
  UPDATED: 'December 2026',

  SECTIONS: [
    { id: 'cosa-fare', label: 'What to do' },
    { id: 'diritti', label: 'Refunds and rights' },
    { id: 'reclami', label: 'If you are not refunded' },
    { id: 'regole', label: 'How strikes work in Italy' },
    { id: 'link', label: 'Official links' },
  ],

  STEPS: [
    {
      when: 'As soon as it is announced',
      title: 'Find out in time',
      items: [
        <>Transport strikes in Italy must be announced at least 10 days ahead: they appear on the <Link to="/">board</Link> as soon as the Ministry publishes them.</>,
        <>Choose your cities and transport in your <Link to="/account">preferences</Link> and subscribe to the calendar: new strikes reach your phone by themselves.</>,
        <>Have a train ticket? From this moment you can already cancel and get a full refund.</>,
      ],
    },
    {
      when: 'The day before',
      title: 'Plan your journey',
      items: [
        <>Open the strike’s page: it shows the hours when buses, metro, trains and flights still run.</>,
        <>For trains and flights the time window is not enough: check that your train or flight is on the guaranteed list.</>,
        <>Strikes are sometimes called off at the last minute: the board shows them as Cancelled.</>,
      ],
    },
    {
      when: 'On the day and after',
      title: 'Claim what you are owed',
      items: [
        <>The strike’s page collects notices from the operators, for example which metro lines are closed.</>,
        <>Keep tickets and receipts for taxis, meals and hotels: you need them for refunds and compensation.</>,
        <>Ask the company you travelled with for a refund: below you will find how, for each type of transport.</>,
      ],
    },
  ],

  MODES: [
    { key: 'treni', label: 'Trains', Icon: TrainFront },
    { key: 'aerei', label: 'Flights', Icon: Plane },
    { key: 'mezzi', label: 'Bus, tram and metro', Icon: Bus },
    { key: 'traghetti', label: 'Ferries', Icon: Ship },
  ],

  RIGHTS: {
    treni: {
      rows: [
        ['You decide not to travel because of the strike',
          'A full refund of your ticket, with no deductions, from the moment the strike is announced until your booked train departs.'],
        ['Your train is cancelled or expected to be more than 60 minutes late',
          'Choose between a full refund and an alternative journey. If your outbound trip is affected, the return ticket bought with it is refunded too.'],
        ['You travel anyway and arrive late',
          'Compensation of 25% of the fare for a delay of 60 to 119 minutes, and 50% from 120 minutes. A strike by the railway’s own staff does not exempt it from paying.'],
        ['You have an Italo ticket for a train that is not guaranteed',
          'You can move to a guaranteed train at no cost with Italo’s online change service. If your train is cancelled or more than 60 minutes late, you are entitled to a full refund.'],
        ['You have a season ticket',
          'Refunds apply to single tickets. For season tickets and carnets the operator’s conditions of carriage apply, and they usually do not refund a single strike day.'],
      ],
      how: 'Trenitalia: in the app, with the form on its website, at the ticket office, by chat or through the call centre, within 12 months. For delays you can also use the common EU form. Italo: on its website, in the app or through customer service.',
      sources: [
        ['Trenitalia refunds (Italian)', 'https://www.trenitalia.com/it/informazioni/la-guida-del-viaggiatore/i-rimborsi.html'],
        ['Trenitalia guaranteed trains (Italian)', 'https://www.trenitalia.com/it/informazioni/treni-garantiti-incasodisciopero.html'],
        ['Rail passenger rights (EU)', 'https://europa.eu/youreurope/citizens/travel/passenger-rights/rail/index_en.htm'],
      ],
    },
    aerei: {
      rows: [
        ['Your flight is cancelled, for any reason',
          'Choose between a refund of your ticket and another flight. While you wait, the airline must provide meals, drinks and, if needed, a hotel.'],
        ['The airline’s own staff are on strike (pilots, cabin crew)',
          'You are also owed compensation of €250, €400 or €600, depending on distance: the EU Court of Justice has ruled that this kind of strike is not an extraordinary circumstance.'],
        ['Outside staff are on strike (air traffic control, airport)',
          'Refund or another flight, plus assistance, yes; cash compensation usually not, because the cause is outside the airline’s control.'],
        ['The airline tells you at least 14 days in advance',
          'No compensation is due, but you can still choose between a refund and another flight.'],
        ['Your flight departs in a protected time window',
          'Flights scheduled to depart between 7 and 10 am and between 6 and 9 pm must operate, as must those on ENAC’s list of guaranteed flights.'],
      ],
      how: 'Write to the airline with your booking reference and receipts. If it does not reply or refuses, you can complain to ENAC, the Italian Civil Aviation Authority, or ask for free conciliation (see below).',
      sources: [
        ['Flight cancellations (ENAC, Italian)', 'https://www.enac.gov.it/passeggeri/diritti-dei-passeggeri/cancellazione-del-volo/'],
        ['Guaranteed flights (ENAC, Italian)', 'https://www.enac.gov.it/passeggeri/voli-garantiti-in-caso-di-sciopero'],
        ['Air passenger rights (EU)', 'https://europa.eu/youreurope/citizens/travel/passenger-rights/air/index_en.htm'],
      ],
    },
    mezzi: {
      rows: [
        ['Your bus or metro does not come',
          'There is no national refund rule for city transport: it depends on your operator’s service charter, and there is often no refund for a strike day.'],
        ['You still need to get around',
          'Use the guaranteed hours: every strike’s page shows them, operator by operator. With some operators, such as GTT in Turin, journeys that start inside the window reach their destination.'],
        ['You travel on a long-distance coach (over 250 km)',
          'If the journey is cancelled or departs more than 2 hours late, choose between a refund and an alternative journey (EU bus passenger rules).'],
      ],
      how: 'For city transport, contact the operator: the rules are in its service charter. For long-distance coaches, write to the company and, if it does not reply, to the Italian Transport Regulation Authority.',
      sources: [
        ['Bus and coach passenger rights (EU)', 'https://europa.eu/youreurope/citizens/travel/passenger-rights/bus-and-coach/index_en.htm'],
      ],
    },
    traghetti: {
      rows: [
        ['Your sailing is cancelled or departs more than 90 minutes late',
          'Choose between a refund of your ticket and an alternative journey at no cost. While you wait, the company must provide meals and drinks and, if needed, accommodation.'],
      ],
      how: 'Write to the ferry company; if it does not reply or refuses, you can contact the Italian Transport Regulation Authority.',
      sources: [
        ['Sea passenger rights (EU)', 'https://europa.eu/youreurope/citizens/travel/passenger-rights/ship/index_en.htm'],
      ],
    },
  },

  COMPLAINT: [
    {
      title: 'Complain to the company',
      text: 'Write to whoever sold you the journey, attaching your ticket and receipts. For trains you have 3 months; the company normally replies within 30 days.',
    },
    {
      title: 'Free conciliation',
      text: 'If you get no answer after 30 days, or the answer does not satisfy you, ask the Italian Transport Regulation Authority for conciliation: it is online and covers trains, ferries, buses and flights. It requires an Italian digital ID (SPID or CIE).',
    },
    {
      title: 'Report it to the authority',
      text: 'You can also report a breach of your rights: to the Transport Regulation Authority for trains, buses and ferries, to ENAC for flights.',
    },
  ],

  RULES: [
    {
      title: 'Notice',
      text: 'A transport strike in Italy must be announced at least 10 days ahead and goes on the Ministry of Transport’s list. That is where ScioperiFacili gets it from.',
    },
    {
      title: 'Guaranteed hours',
      text: 'During certain hours services must run anyway. They vary by operator and between weekdays and holidays: each strike’s page shows them.',
    },
    {
      title: 'Strike-free periods',
      text: 'At certain times of year strikes in passenger transport are not allowed, such as over Christmas: from 17 December to 7 January.',
    },
    {
      title: 'Cancellations and postponements',
      text: 'A union can call off or postpone a strike even at the last minute. The board marks it as cancelled and the calendar shows it as cancelled.',
    },
  ],

  OFFICIAL_LINKS: [
    ['Official list of strikes (Italian)', 'Italian Ministry of Transport', 'https://scioperi.mit.gov.it/scioperi'],
    ['Guaranteed trains during strikes', 'Trenitalia', 'https://www.trenitalia.com/it/informazioni/treni-garantiti-incasodisciopero.html'],
    ['Guaranteed flights during strikes', 'ENAC', 'https://www.enac.gov.it/passeggeri/voli-garantiti-in-caso-di-sciopero'],
    ['Complaints and conciliation', 'Italian Transport Regulation Authority', 'https://www.autorita-trasporti.it'],
    ['Passenger rights in the EU', 'Your Europe, European Commission', 'https://europa.eu/youreurope/citizens/travel/passenger-rights/index_en.htm'],
    ['Italo travel updates', 'Italo', 'https://www.italotreno.com'],
  ],

  UI: {
    pageTitle: 'Guide: what to do, refunds and rights',
    heroTitle: 'Guide to strike days in Italy',
    heroText: 'What to do when a strike is announced, when you are entitled to a refund and how to get it, for trains, flights, city transport and ferries.',
    heroModes: 'How are you travelling?',
    heroModesLabel: 'Go to your rights by type of transport',
    navTitle: 'In this guide',
    whatToDo: 'What to do when there is a strike',
    rights: 'Refunds and rights',
    rightsLead: 'Choose your transport: for each situation you will find what you are owed. The rules apply to journeys in Italy and the European Union.',
    rightsNote: (updated) => `Summary of the rules in force in ${updated}; this is not legal advice. For your case, the operator’s conditions of carriage and the EU regulations listed in the sources apply.`,
    complaints: 'If you are not refunded',
    rules: 'How strikes work in Italy',
    links: 'Official links',
    dataNote: 'ScioperiFacili takes strikes from the Italian Ministry of Transport’s official list and checks them against notices from Trenitalia, Trenord, ATM, Roma Mobilità, GTT and ANM. When a notice is not on the Ministry’s list, the strike is shown as unconfirmed.',
    tabsLabel: 'Type of transport',
    colIf: 'If',
    colRight: 'You are entitled to',
    howTitle: 'How to claim',
    compLabel: 'Compensation for a cancelled flight, by distance',
    comp: [['€250', 'up to 1,500 km'], ['€400', '1,500 to 3,500 km, and all flights within the EU over 1,500 km'], ['€600', 'over 3,500 km, outside the EU']],
  },
};

export const GUIDE = { it: IT, en: EN };
