# WebAppSciopero
# 🚆 ScioperiFacili (Public Transit Strikes Tracker)

**ScioperiFacili** è una web app collaborativa pensata per permettere agli utenti di visualizzare in modo semplice, rapido e aggiornato tutti gli scioperi dei trasporti pubblici nella propria città. 

Il progetto unisce l'automazione del **Web Scraping** per la raccolta dei dati con un sistema di **crowdsourcing** basato sulla reputazione delle fonti, gestito direttamente dalla community.

---

## 🚀 Funzionalità Principali

* **Visualizzazione in Tempo Reale:** Elenco aggiornato degli scioperi dei trasporti pubblici locali e nazionali.
* **Filtri Rapidi:** Ricerca immediata per città (es. Milano, Roma), data e tipologia di mezzo (Treno, Metro, Bus).
* **Mappa delle Linee Colpite:** Dettaglio interattivo che mostra quali linee specifiche sono attive e quali sono chiuse durante lo sciopero.
* **Sistema di Voto (Reputazione Fonti):** Gli utenti registrati possono esprimere un feedback sull'affidabilità delle fonti, aiutando l'algoritmo a filtrare le notizie dubbie o errate.
* **Accesso Protetto:** Funzionalità base accessibili liberamente, con sezioni avanzate (dettagli e voti) riservate agli utenti autenticati.

---

## 🛠️ Stack Tecnologico

### Frontend
* **React** (con Vite) per un'interfaccia utente moderna, reattiva e ottimizzata *Mobile-First*.
* **React Router** per la gestione delle rotte e protezione delle pagine tramite token JWT.

### Backend & Database
* **Python / FastAPI** per lo sviluppo delle API REST ad alte prestazioni.
* **PostgreSQL & SQLAlchemy** per la gestione relazionale dei dati (utenti, scioperi, fonti e voti).
* **BeautifulSoup / Playwright** per il motore di Web Scraping automatizzato (tramite task scheduler periodico).

---

## 📂 Architettura delle API

La comunicazione tra il frontend in React e il backend in FastAPI segue una struttura standardizzata:
* `POST /api/auth/register` - Registrazione nuovo utente
* `POST /api/auth/login` - Autenticazione e rilascio Token JWT
* `GET /api/scioperi` - Lista degli scioperi con filtri e paginazione
* `GET /api/scioperi/{id}` - Dettagli avanzati e mappa delle linee (Protetto)
* `GET /api/fonti` - Elenco delle fonti monitorate e punteggio di affidabilità
* `POST /api/fonti/{id}/voti` - Invio voto di affidabilità sulla fonte (Protetto)
* `GET /api/auth/me` - Utente collegato al token (Protetto)
* `DELETE /api/auth/me` - Eliminazione dell'account e dei suoi voti (Protetto)
* `POST /api/scioperi/trigger-spider` - Avvio manuale dello spider (richiede l'header `X-Admin-Token`)

Ogni sciopero restituito da `GET /api/scioperi` contiene anche `fonti`: l'elenco `[{id, nome}]` delle fonti che lo hanno segnalato.

---

## 📱 Wireframe della Home (Mobile View)

```

+--------------------------------------------------+
| [Menu]       SCIOPERI FACILI          [Login]    |
+--------------------------------------------------+
| 🔍 Cerca città o settore...                      |
+--------------------------------------------------+
| [ 🏙️ Milano ] [ 🏛️ Roma ] [ 🚆 Tutti ]          |
+--------------------------------------------------+
| 🔴 Milano - TPL (ATM)                            |
| 📅 Lun 15 Giu, 08:30 - 12:30                     |
| 📝 Sciopero generale del trasporto locale.       |
| Fonte: ATM Milano (Affidabilità: 85%)            |
| [🔒 Visualizza Dettagli e Mappa]                 |
+--------------------------------------------------+

```
## 📄 Documentazione del Progetto
La specifica tecnica completa, l'analisi dei requisiti e la progettazione dell'architettura sono disponibili all'interno del file `documentazione.txt` nel repository.

---

## 👥 Contributi
Questo è un progetto in continua evoluzione. Se vuoi suggerire miglioramenti, segnalare bug o proporre nuove fonti da monitorare, sentiti libero di aprire una *Pull Request* o una *Issue*.

```

---

FONTI E SPIDER:
- Fonte principale: portale del MIT (https://scioperi.mit.gov.it/scioperi), letto con una semplice richiesta HTTP
  (backend/scraper/mit.py). Se la tabella non risponde si usa il feed RSS https://scioperi.mit.gov.it/feed.
  Ogni sciopero salva orari, regione, provincia, azienda, sindacati, modalità e rilevanza.
- Aziende di trasporto (backend/scraper/companies.py), lette con semplici richieste HTTP:
  - Roma Servizi per la Mobilità (rete ATAC): API WordPress https://romamobilita.it/wp-json/wp/v2/infomobilita
    (il sito di ATAC ha una protezione anti-bot, quindi non viene letto direttamente)
  - GTT Torino: canale Telegram pubblico degli avvisi, anteprima web https://t.me/s/gttavvisi
  - Trenitalia: pagina Notizie Infomobilità
  Gli avvisi che smentiscono ("GTT non è coinvolta...") vengono scartati.
- ANM Napoli: sito generato via JavaScript, letto con Playwright insieme alle fonti qui sotto.
- Fonti secondarie (ATM, Trenord, Sky TG24, Leggo): servono Playwright e il suo browser
  (`playwright install chromium`). Se mancano, lo spider salva comunque i dati del MIT e il log risulta PARTIAL.
- Le notizie che corrispondono a uno sciopero MIT diventano una conferma; le altre compaiono come "da verificare".
- Lo spider gira all'avvio del backend e poi ogni 2 ore. Esito in http://localhost:8000/api/logs

FERMATE VICINE E METEO (home):
- GET /api/fermate?lat=..&lon=.. restituisce le stazioni e fermate più vicine per ogni mezzo entro 10 km.
  Fonte: Transitous (https://transitous.org), dati GTFS ufficiali delle aziende. Cache di 24 ore per zona.
- Il meteo arriva da Open-Meteo (https://open-meteo.com), chiamato direttamente dal browser.
  Entrambi i servizi sono gratuiti e non richiedono chiavi.

CONFIGURAZIONE:
Copia backend/.env.example in backend/.env e compila i valori.
- SECRET_KEY è obbligatoria (firma i token di login): python -c "import secrets; print(secrets.token_urlsafe(64))"
- ADMIN_TOKEN abilita l'avvio manuale dello spider:
  curl -X POST http://localhost:8000/api/scioperi/trigger-spider -H "X-Admin-Token: <il tuo ADMIN_TOKEN>"

AVVIO BACKEND: 
cd backend
source venv/bin/activate
./venv/bin/uvicorn main:app --reload

AVVIO FRONTEND: 
npm run dev

sistemare il fatto che una card mostra più scioperi insieme, check perché alcuni mi sa che non si vedono, inserire nuove fonti