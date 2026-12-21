# 🚆 ScioperiFacili

**ScioperiFacili** raccoglie in un unico posto gli scioperi dei trasporti in Italia: l'elenco
ufficiale del Ministero dei Trasporti, confermato dagli avvisi delle aziende di trasporto, mostrato
come un tabellone di stazione.

---

## Funzionalità

* **Tabellone dei prossimi scioperi** con fasce orarie, città, mezzo e azienda; selettore **Per me / Tutti**.
* **Fasce di garanzia** sulla scheda di ogni sciopero: gli orari in cui ATM, ATAC, GTT, ANM, Trenitalia, Trenord e i voli (ENAC) funzionano comunque, per giorni feriali e festivi, con il link agli elenchi ufficiali. I dati sono in `backend/guarantees.py`.
* **Scioperi revocati**: restano sul tabellone con l'etichetta REVOCATO fino alla loro data; nel calendario abbonato diventano eventi annullati.
* **Scioperi sul mio tragitto** (non è un navigatore): l'utente indica lo spostamento che fa di solito e a che ora; il sito ricava i mezzi usati con Transitous (o, se mancano gli orari, dalle fermate di partenza e arrivo), riconosce le aziende di ogni tratta e lo confronta con gli scioperi dei prossimi 60 giorni (stesso mezzo, stessa azienda o zona, orario del viaggio). Per ogni sciopero mostra le fasce garantite e un'alternativa senza il mezzo coinvolto. Le fermate vicine diventano suggerimenti di partenza ("Parti da qui"); i tragitti si salvano nel browser e sull'account.
* **Italiano e inglese**: selettore IT | EN nella barra in alto. Alla prima visita il sito usa la lingua del browser, poi ricorda la scelta (anche sull'account). I link condivisi portano la lingua (`?lang=en`) e il calendario abbonato ha i titoli in inglese. I testi che arrivano dal Ministero e dalle aziende restano in italiano, con una nota.
* **Avvisi delle aziende**: la scheda mostra in ordine di ora gli avvisi pubblicati dalle aziende su quello sciopero (per esempio "metro A chiusa"); il giorno dello sciopero il tabellone segna "Avvisi di oggi".
* **Per me**: scegli regioni/città e mezzi (pagina Preferenze). Senza scelta contano i mezzi per passeggeri: merci e autostrade restano esclusi.
* **Calendario da abbonare** (Google Calendar, iPhone, Outlook) filtrato sulle tue preferenze: si aggiorna da solo, senza account.
* **Account facoltativo**: le preferenze valgono su tutti i dispositivi e si possono confermare gli avvisi non ancora ufficiali.
* **Indirizzi veri**: ogni sciopero ha la sua pagina (`/sciopero/123`) da condividere; i filtri finiscono nell'indirizzo (`/scioperi?citta=Roma&mezzo=TPL`).
* **Mappa** delle regioni (`/mappa/Lazio`), **fascia delle prossime 8 settimane**, **fermate vicine** entro 10 km con navigazione Google Maps, **meteo** con i giorni di sciopero evidenziati.
* **Segnalazioni** dal modulo di Supporto, salvate nel database.

---

## Fonti dei dati

| Fonte | Cosa fornisce | Come |
|---|---|---|
| Ministero dei Trasporti, Osservatorio sui conflitti sindacali | Elenco ufficiale, con orari, regione, provincia, sindacati | HTTP (`scraper/mit.py`), riserva: feed RSS |
| Roma Servizi per la Mobilità | Avvisi sulla rete ATAC | API WordPress (`scraper/companies.py`) |
| GTT Torino | Avvisi dal canale Telegram pubblico | HTTP sull'anteprima `t.me/s/gttavvisi` |
| Trenitalia | Notizie Infomobilità | HTTP |
| ATM Milano, Trenord, ANM Napoli | Avvisi sui siti aziendali | Playwright (siti generati via JavaScript) |
| Transitous | Fermate vicine (orari ufficiali GTFS) | HTTP, cache 24 h (`routers/nearby.py`) |
| Open-Meteo | Previsioni meteo | Chiamato dal browser |
| openpolis | Confini regionali della mappa (CC BY 4.0) | File statico |

Ogni riga del MIT è uno sciopero distinto. Un avviso aziendale che corrisponde a uno sciopero del MIT
(stesso giorno, luogo e settore) ne diventa una fonte di conferma; se non trova corrispondenza compare
come **da verificare**. Gli avvisi che smentiscono ("GTT non è coinvolta…") vengono scartati.
Il sito di ATAC non viene letto direttamente perché è protetto da un sistema anti-bot.

---

## Monitoraggio delle fonti

Lo spider gira all'avvio e poi ogni 2 ore. Ogni giro registra quanti avvisi ha letto ogni fonte.

* `GET /api/logs/stato` – stato dell'ultimo giro; se `da_controllare` non è vuoto, uno scraper va sistemato.
* `GET /api/logs` – storico dei giri con i conteggi per fonte.

Se una fonte che di solito contiene avvisi (MIT, Roma Mobilità, GTT, ANM) ne restituisce zero, il giro
risulta `PARTIAL` con un avviso: quasi sempre il sito ha cambiato formato.

---

## API principali

* `GET /api/tragitto?da=lat,lon&a=lat,lon&ora=HH:MM` – percorso abituale e scioperi che lo toccano; `GET /api/tragitto/luoghi?q=` – ricerca di fermate e indirizzi
* `GET /api/scioperi` – scioperi in programma (filtri: `citta`, `settore`, `solo_ufficiali`, `includi_revocati`…).
  Ogni sciopero ha anche `revocato`, `fasce_garanzia`, `aggiornamenti` e `in_diretta`.
* `GET /api/scioperi/{id}` – dettaglio di uno sciopero
* `GET /api/calendario.ics?luoghi=Lazio,Roma&mezzi=TPL,Ferroviario` – calendario da abbonare
* `GET /api/fermate?lat=..&lon=..` – fermate vicine entro 10 km
* `POST /api/auth/register`, `POST /api/auth/login`, `GET|DELETE /api/auth/me`
* `GET|PUT /api/auth/me/preferenze` – preferenze dell'account
* `POST /api/fonti/{id}/voti` – conferma di un avviso non ufficiale (con login)
* `POST /api/segnalazioni` – invio dal modulo di Supporto
* Amministrazione, con header `X-Admin-Token` uguale ad `ADMIN_TOKEN`:
  `POST /api/scioperi/trigger-spider`, `GET /api/segnalazioni`, `POST /api/segnalazioni/{id}/gestita`

Documentazione interattiva: http://localhost:8000/docs

---

## Lingue

I testi dell'interfaccia sono scritti con la traduzione accanto, `t('Tutti gli scioperi', 'All strikes')`
(vedi `frontend/src/lib/i18n.jsx`). I contenuti lunghi della Guida sono in `frontend/src/components/guideContent.jsx`,
uno per lingua. Lato server, `?lang=en` traduce le fasce di garanzia (`backend/guarantees.py`) e il calendario.

---

## Sviluppo in locale

Configurazione: copia `backend/.env.example` in `backend/.env` e compila i valori
(`SECRET_KEY` è obbligatoria; `ADMIN_TOKEN` abilita le rotte di amministrazione).

Backend (Python 3.11):

```bash
cd backend
python3.11 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
playwright install chromium        # solo per ATM, Trenord e ANM
uvicorn main:app --reload
```

Frontend:

```bash
cd frontend
npm install
npm run dev                        # http://localhost:5173
```

Il frontend chiama il backend su `http://localhost:8000`; per un indirizzo diverso imposta `VITE_API_URL`.
La posizione per le fermate vicine funziona solo su `localhost` o su HTTPS.

### Test

```bash
cd backend
pip install -r requirements-dev.txt
pytest
```

I test non usano la rete: ogni fonte è provata su una copia salvata delle sue pagine in
`backend/tests/fixtures/`. Se un sito cambia formato, aggiorna la copia e i test indicano quale parser sistemare.

---

## Pubblicazione con Docker

```bash
cp deploy.env.example .env     # compila PUBLIC_URL, POSTGRES_PASSWORD, SECRET_KEY, ADMIN_TOKEN
docker compose up -d --build
```

Servizi: `db` (PostgreSQL), `backend` (API), `spider` (raccolta ogni 2 ore, processo separato),
`frontend` (nginx: sito statico e inoltro di `/api` al backend). Il sito risponde sulla porta `HTTP_PORT`
(predefinita 8080). Per HTTPS, necessario per la geolocalizzazione e per abbonarsi al calendario da
Google, mettilo dietro un reverse proxy (Caddy, Traefik o quello del tuo hosting) e imposta `PUBLIC_URL`
con l'indirizzo `https://`.

---

## Contributi

Progetto in evoluzione: per suggerimenti, errori o nuove fonti da monitorare apri una *Issue* o una *Pull Request*.
