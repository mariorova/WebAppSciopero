"""Il mio tragitto: percorso abituale confrontato con gli scioperi (risposte reali di Transitous)."""
import asyncio
from datetime import datetime

import pytest

from conftest import fixture_json
from routers import journey

ROMA = "41.9010,12.5017"
OSTIENSE = "41.8722,12.4836"


@pytest.fixture(autouse=True)
def empty_strikes(app):
    """Il database di test è condiviso tra i file: ogni test parte senza scioperi."""
    from database import SessionLocal
    from models.strike import Strike
    session = SessionLocal()
    session.query(Strike).delete()
    session.commit()
    session.close()


@pytest.fixture()
def transitous(monkeypatch):
    """Transitous finto: percorso Roma Termini -> Ostiense (bus Atac o treni Trenitalia)."""
    plan = fixture_json("transitous_plan_roma.json")
    geo = fixture_json("transitous_geocode_roma.json")
    calls = []
    journey._cache.clear()

    def fake_plan(origin, dest, when, transit_modes=None):
        calls.append(transit_modes)
        if transit_modes is None:
            return plan
        rail = transit_modes.startswith("RAIL")
        keep = [i for i in plan["itineraries"]
                if all(leg["mode"] == "WALK" or ("RAIL" in leg["mode"]) == rail for leg in i["legs"])]
        return {"itineraries": keep, "direct": []}

    monkeypatch.setattr(journey, "fetch_plan", fake_plan)
    monkeypatch.setattr(journey, "fetch_area", lambda lat, lon: {"citta": "Roma", "regione": "Lazio"})
    return {"calls": calls, "geo": geo}


def add_strike(db, **kw):
    from models.strike import Strike
    from models.source import Source
    from scraper.mit import SOURCE_NAME
    src = db.query(Source).filter_by(name=SOURCE_NAME).first()
    if not src:
        src = Source(name=SOURCE_NAME, url="https://scioperi.mit.gov.it")
        db.add(src)
        db.flush()
    base = dict(city="Roma", region="Lazio", sector="TPL", description="Sciopero di prova", source_id=src.id,
                start_time=datetime(2027, 1, 22), end_time=datetime(2027, 1, 22, 23, 59), has_time=False,
                fingerprint=f"test-{kw.get('company')}-{kw.get('sector')}-{kw.get('city')}", status="programmato",
                relevance="Locale")
    base.update(kw)
    s = Strike(**base)
    db.add(s)
    db.commit()
    return s


def test_aziende_riconosciute():
    assert journey.entity_of("Atac") == "atac"
    assert journey.entity_of("Azienda Napoletana Mobilità") == "anm"
    assert journey.entity_of("GTT Servizio Urbano") == "gtt"
    assert journey.entity_of("TRENITALIA") == "trenitalia"
    assert journey.entity_of("Trenitalia Tper") == "tper"
    assert journey.entity_of("Schweizerische Bundesbahnen SBB") == ""


def test_percorso_semplificato_e_ordinato(transitous):
    options = journey.best_options(fixture_json("transitous_plan_roma.json"))
    first = options[0]
    # il treno diretto (14 minuti, nessun cambio) viene prima del bus 75 (38 minuti)
    assert first["tratti"][0]["mezzo"] == "treno" and first["tratti"][0]["ente"] == "trenitalia"
    assert first["cambi"] == 0 and first["durata_min"] == 14
    assert any(o["tratti"][0]["linea"] == "75" and o["tratti"][0]["ente"] == "atac" for o in options)


def test_giorno_di_riferimento_feriale():
    venerdi = datetime(2027, 1, 15, 18, 0, tzinfo=journey.ROME)
    ref = journey.reference_departure("07:45", venerdi)
    assert ref.weekday() == 0 and ref.day == 18 and (ref.hour, ref.minute) == (7, 45)


def test_sciopero_atac_tocca_il_bus_e_propone_il_treno(client, db, transitous):
    add_strike(db, company="ATAC", category="PERSONALE SOC. ATAC", description="ATAC 24 ore")
    data = client.get("/api/tragitto", params={"da": ROMA, "a": OSTIENSE, "ora": "07:30"}).json()
    bus = next(o for o in data["opzioni"] if o["tratti"][0]["linea"] == "75")
    assert len(bus["scioperi"]) == 1
    hit = bus["scioperi"][0]
    assert hit["sciopero"]["ufficiale"] is True
    assert hit["livello"] == "coinvolto" and hit["famiglie"] == ["urbano"]
    # fasce ATAC e alternativa in treno, che lo sciopero ATAC non tocca
    assert [f["chiave"] for f in hit["fasce"]] == ["atac"]
    assert hit["alternativa"]["tratti"][0]["mezzo"] == "treno"
    # il percorso in treno non è toccato dallo sciopero ATAC
    rail = next(o for o in data["opzioni"] if o["tratti"][0]["mezzo"] == "treno" and o["cambi"] == 0)
    assert rail["scioperi"] == []


def test_sciopero_nazionale_treni_e_possibile(client, db, transitous):
    add_strike(db, city="Nazionale", region=None, sector="Ferroviario", company=None, relevance="Nazionale",
               category="PERSONALE GRUPPO FS", description="Sciopero nazionale treni")
    data = client.get("/api/tragitto", params={"da": ROMA, "a": OSTIENSE}).json()
    rail = data["opzioni"][0]
    assert rail["scioperi"][0]["livello"] == "possibile"
    assert rail["scioperi"][0]["alternativa"]["tratti"][0]["mezzo"] == "bus"


def test_sciopero_di_altre_aziende_o_citta_ignorato(client, db, transitous):
    add_strike(db, company="ATM DI MILANO", category="PERSONALE SOC. ATM DI MILANO", city="Milano", region="Lombardia")
    add_strike(db, company=None, city="Torino", region="Piemonte", description="TPL Torino")
    add_strike(db, sector="Ferroviario", city="Nazionale", region=None, company="RFI",
               category="PERSONALE RFI IMPIANTI MANUTENZIONE", relevance="Nazionale")
    add_strike(db, sector="Ferroviario", city="Lombardia", region="Lombardia", company="TRENORD",
               category="PERSONALE TRENORD", relevance="Regionale")
    data = client.get("/api/tragitto", params={"da": ROMA, "a": OSTIENSE}).json()
    assert all(o["scioperi"] == [] for o in data["opzioni"])


def test_stessa_azienda_in_altra_regione_ignorata(client, db, transitous):
    add_strike(db, sector="Ferroviario", city="Sicilia", region="Sicilia", company="TRENITALIA DIREZIONE REGIONALE SICILIA",
               category="PERSONALE EQUIPAGGI DELLA SOC. TRENITALIA DIREZIONE REGIONALE SICILIA", relevance="Regionale")
    data = client.get("/api/tragitto", params={"da": ROMA, "a": OSTIENSE}).json()
    assert all(o["scioperi"] == [] for o in data["opzioni"])


def test_sciopero_fuori_dall_orario_del_viaggio(client, db, transitous):
    # il bus 75 delle 7:42 (ora italiana) arriva alle 8:16: uno sciopero ATAC dalle 9 alle 17 non lo tocca
    add_strike(db, company="ATAC", has_time=True, fingerprint="atac-9-17",
               start_time=datetime(2027, 1, 22, 9, 1), end_time=datetime(2027, 1, 22, 17, 0))
    # uno sciopero dalle 21 del giorno prima alle 21 sì (treni nazionali)
    add_strike(db, sector="Ferroviario", city="Nazionale", region=None, company=None, relevance="Nazionale",
               category="PERSONALE GRUPPO FS", has_time=True, fingerprint="fs-21-21",
               start_time=datetime(2027, 1, 27, 21), end_time=datetime(2027, 1, 28, 20, 59))
    data = client.get("/api/tragitto", params={"da": ROMA, "a": OSTIENSE, "ora": "07:30"}).json()
    bus = next(o for o in data["opzioni"] if o["tratti"][0]["linea"] == "75")
    assert bus["scioperi"] == []
    rail = data["opzioni"][0]
    assert [h["sciopero"]["data_inizio"][:10] for h in rail["scioperi"]] == ["2027-01-27"]


def test_scioperi_revocati_e_passati_ignorati(client, db, transitous):
    add_strike(db, company="ATAC", status="revocato", fingerprint="rev")
    add_strike(db, company="ATAC", start_time=datetime(2020, 1, 1), end_time=datetime(2020, 1, 1, 23), fingerprint="old")
    data = client.get("/api/tragitto", params={"da": ROMA, "a": OSTIENSE}).json()
    assert all(o["scioperi"] == [] for o in data["opzioni"])


def test_parametri_non_validi(client, transitous):
    assert client.get("/api/tragitto", params={"da": "45,9", "a": "45,9"}).status_code == 422
    assert client.get("/api/tragitto", params={"da": "48.85,2.35", "a": OSTIENSE}).status_code == 422  # Parigi
    assert client.get("/api/tragitto", params={"da": ROMA, "a": OSTIENSE, "ora": "25:00"}).status_code == 422


def test_ricerca_luoghi(transitous):
    places = journey.parse_places(transitous["geo"]["geocode"])
    assert places[0] == {"nome": "ROMA TERMINI", "zona": "Roma, Lazio", "lat": 41.9005, "lon": 12.50203,
                         "tipo": "fermata", "mezzi": ["bus", "treno"]}
    assert places[1]["mezzi"] == ["metro"]


def test_tragitti_salvati_sull_account(client):
    client.post("/api/auth/register", json={"username": "tina", "email": "t@example.com", "password": "Prova1234"})
    token = client.post("/api/auth/login", json={"email": "t@example.com", "password": "Prova1234"}).json()["access_token"]
    h = {"Authorization": f"Bearer {token}"}
    trip = {"nome": "Casa → Ufficio", "da": {"nome": "Casa", "lat": 41.9, "lon": 12.5},
            "a": {"nome": "ROMA OSTIENSE", "lat": 41.87, "lon": 12.48}, "ora": "07:45",
            "percorso": "bus:75:atac"}
    saved = client.put("/api/auth/me/preferenze", headers=h, json={"luoghi": [], "mezzi": [], "tragitti": [trip]}).json()
    assert saved["tragitti"] == [trip]
    # un salvataggio senza tragitti (versione precedente del sito) non li cancella
    client.put("/api/auth/me/preferenze", headers=h, json={"luoghi": ["Lazio"], "mezzi": []})
    assert client.get("/api/auth/me/preferenze", headers=h).json()["tragitti"] == [trip]
    bad = {**trip, "ora": "7:45"}
    assert client.put("/api/auth/me/preferenze", headers=h, json={"luoghi": [], "mezzi": [], "tragitti": [bad]}).status_code == 422


# ---------------------------------------------------------------- senza orari: stima dei mezzi
OSNAGO = "45.67873,9.38711"
GARIBALDI = "45.48492,9.18769"
STOPS_OSNAGO = [{"name": "Osnago", "stopId": "it-Lombardia-Trenord_S01512", "modes": ["REGIONAL_RAIL"]}]
STOPS_GARIBALDI = [  # fermate reali entro 400 metri da Milano Porta Garibaldi
    {"name": "Milano Porta Garibaldi", "stopId": "ch-opentransportdataswiss26_8301645", "modes": ["SUBURBAN"]},
    {"name": "stazione garibaldi m2 m5", "stopId": "it-Lombardia-ATM_17329", "modes": ["TRAM"]},
    {"name": "stazione garibaldi m2 m5", "stopId": "it-Lombardia-ATM_15671", "modes": ["BUS"]},
    {"name": "MILANO PORTA GARIBALDI", "stopId": "it-trenitalia_01645",
     "modes": ["HIGHSPEED_RAIL", "LONG_DISTANCE", "NIGHT_RAIL", "REGIONAL_RAIL"]},
]


@pytest.fixture()
def no_timetable(monkeypatch):
    """Come Transitous oggi per Trenord: la stazione esiste, ma non ci sono orari."""
    journey._cache.clear()
    monkeypatch.setattr(journey, "fetch_plan", lambda *a, **k: {"itineraries": [], "direct": []})
    monkeypatch.setattr(journey, "fetch_area", lambda lat, lon: {"citta": "Osnago" if lat > 45.6 else "Milano", "regione": "Lombardia"})
    monkeypatch.setattr(journey, "fetch_stops_near", lambda lat, lon: STOPS_OSNAGO if lat > 45.6 else STOPS_GARIBALDI)


def test_azienda_dal_codice_della_fermata():
    assert journey.entity_of_stop("it-Lombardia-Trenord_S01512") == "trenord"
    assert journey.entity_of_stop("it-Lombardia-ATM_17329") == "atm"
    assert journey.entity_of_stop("it-trenitalia_01645") == "trenitalia"
    assert journey.entity_of_stop("it-Lazio-Rome_82134") == ""


def test_senza_orari_stima_il_treno_trenord(client, db, no_timetable):
    add_strike(db, sector="Ferroviario", city="Lombardia", region="Lombardia", company="TRENORD",
               category="PERSONALE SOC. TRENORD", relevance="Regionale", fingerprint="trenord")
    data = client.get("/api/tragitto", params={"da": OSNAGO, "a": GARIBALDI, "ora": "10:00"}).json()
    assert data["opzioni"] == []
    stima = data["stima"]
    assert stima["stimato"] is True
    assert [(t["mezzo"], t["ente"], t["azienda"]) for t in stima["tratti"]] == [("treno", "trenord", "Trenord")]
    assert stima["scioperi"][0]["livello"] == "coinvolto" and stima["scioperi"][0]["alternativa"] is None
    kinds = {(m["mezzo"], m["ente"]) for m in data["mezzi_disponibili"]}
    assert {("treno", "trenord"), ("treno", "trenitalia"), ("tram", "atm"), ("bus", "atm")} <= kinds


def test_mezzi_scelti_dall_utente(client, db, no_timetable):
    add_strike(db, company="ATM DI MILANO", category="PERSONALE SOC. ATM DI MILANO", city="Milano", region="Lombardia",
               province="Milano", fingerprint="atm")
    add_strike(db, sector="Ferroviario", city="Lombardia", region="Lombardia", company="TRENORD",
               category="PERSONALE SOC. TRENORD", relevance="Regionale", fingerprint="trenord")
    data = client.get("/api/tragitto", params={"da": OSNAGO, "a": GARIBALDI, "mezzi": "bus:atm"}).json()
    assert [t["mezzo"] for t in data["stima"]["tratti"]] == ["bus"]
    assert [h["sciopero"]["azienda"] for h in data["stima"]["scioperi"]] == ["ATM DI MILANO"]
    # valori non validi ignorati
    assert journey.parse_modes("treno:trenord,aereo:x,bus:sconosciuta,metro:") == [
        {"mezzo": "treno", "ente": "trenord"}, {"mezzo": "metro", "ente": ""}]
