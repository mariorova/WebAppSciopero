"""Spider completo (con le fonti simulate), monitoraggio e API."""
import asyncio
from datetime import datetime

import pytest

from conftest import FakeResponse, FakeSession, MitSession, fixture_json, mit_html


def test_spider_salva_e_segnala_le_anomalie(app, fake_sources, db):
    from models.spider_log import SpiderLog
    asyncio.run(fake_sources.run_spider())
    log = db.query(SpiderLog).order_by(SpiderLog.id.desc()).first()
    assert log.details["mit"]["futuri"] == 29  # 28 in programma + 1 revocato
    # GTT a zero avvisi letti: deve comparire tra le cose da controllare
    assert log.status == "PARTIAL"
    assert any("GTT" in w for w in log.warnings)


def test_id_stabili_tra_due_giri(app, fake_sources, db):
    from models.strike import Strike
    asyncio.run(fake_sources.run_spider())
    first = {s.fingerprint: s.id for s in db.query(Strike).all()}
    asyncio.run(fake_sources.run_spider())
    db.expire_all()
    second = {s.fingerprint: s.id for s in db.query(Strike).all()}
    assert first == second


def test_api_elenco_e_aggancio_delle_conferme(client, fake_sources):
    asyncio.run(fake_sources.run_spider())
    results = client.get("/api/scioperi").json()["results"]
    anm = next(r for r in results if r["azienda"] == "ANM DI NAPOLI")
    assert "ANM Napoli" in anm["fonte_nome"] and anm["ufficiale"]
    usb = next(r for r in results if r["data_inizio"].startswith("2027-02-01") and r["ufficiale"])
    assert "Roma Servizi per la Mobilità" in usb["fonte_nome"]
    # ENAV del 15/01: righe MIT distinte restano card distinte
    assert len([r for r in results if "ENAV" in (r["azienda"] or "")]) == 6


def test_stato_fonti(client, fake_sources):
    asyncio.run(fake_sources.run_spider())
    stato = client.get("/api/logs/stato").json()
    assert stato["fonti"]["mit"]["letti"] == 29
    riepilogo = {r["chiave"]: r["ok"] for r in stato["riepilogo"]}
    assert riepilogo["mit"] is True and riepilogo["gtt"] is False  # GTT simula un sito cambiato
    assert stato["da_controllare"]


def test_fonti_dismesse_rimosse(app, fake_sources, db):
    from models.source import Source
    from models.strike import Strike
    old = Source(name="Leggo.it Cronaca", url="https://www.leggo.it")
    db.add(old)
    db.flush()
    db.add(Strike(city="Roma", sector="TPL", description="vecchio articolo", start_time=datetime(2027, 1, 1),
                  end_time=datetime(2027, 1, 1, 23, 59), source_id=old.id))
    db.commit()
    asyncio.run(fake_sources.run_spider())
    db.expire_all()
    assert db.query(Source).filter(Source.name == "Leggo.it Cronaca").first() is None


def test_trigger_spider_richiede_il_token(client):
    assert client.post("/api/scioperi/trigger-spider").status_code == 403


def test_segnalazioni(client):
    r = client.post("/api/segnalazioni", json={"name": "Anna", "email": "anna@example.com",
                                               "message": "Lo sciopero del 15 ha l'orario sbagliato"})
    assert r.status_code == 201
    assert client.get("/api/segnalazioni").status_code == 403
    elenco = client.get("/api/segnalazioni", headers={"X-Admin-Token": "admin-test"}).json()
    assert elenco[0]["nome"] == "Anna"


def test_fermate_vicine_selezione():
    from routers.nearby import build_groups
    groups = {g["mode"]: g for g in build_groups(fixture_json("transitous_roma.json"), 41.901, 12.502)}
    assert groups["treno"]["stops"][0]["name"] == "Roma Termini"
    assert groups["metro"]["stops"][0]["name"] == "Termini"
    # le stazioni ferroviarie non compaiono tra i bus (bus sostitutivi)
    assert all(s["name"] != "Roma Termini" for s in groups["bus"]["stops"])
    assert all(s["distance_km"] <= 10 for g in groups.values() for s in g["stops"])


def test_calendario_filtrato(client, fake_sources):
    asyncio.run(fake_sources.run_spider())
    r = client.get("/api/calendario.ics", params={"luoghi": "Campania", "mezzi": "TPL"})
    assert r.status_code == 200 and r.headers["content-type"].startswith("text/calendar")
    ics = r.text
    assert ics.startswith("BEGIN:VCALENDAR") and ics.rstrip().endswith("END:VCALENDAR")
    assert "ANM DI NAPOLI" in ics            # TPL in Campania
    assert "AMAT DI PALERMO" not in ics      # altra regione
    assert "SBB CARGO" not in ics            # merci: non è un mezzo scelto
    assert "USB LAVORO PRIVATO" in ics.replace("\r\n ", "") or "Plurisettoriale" in ics  # sciopero di più settori, nazionale
    # nessuna riga oltre 75 byte (regola iCalendar)
    assert all(len(line.encode()) <= 75 for line in ics.split("\r\n"))


def test_calendario_senza_filtri_esclude_merci(client, fake_sources):
    asyncio.run(fake_sources.run_spider())
    ics = client.get("/api/calendario.ics").text
    assert "SBB CARGO" not in ics and "ALTMANN" not in ics   # merci esclusi
    assert "AMAT DI PALERMO" in ics


def test_calendario_in_inglese(client, fake_sources):
    asyncio.run(fake_sources.run_spider())
    ics = client.get("/api/calendario.ics", params={"lang": "en"}).text.replace("\r\n ", "")
    assert "X-WR-CALNAME:Strikes in Italy" in ics
    assert "SUMMARY:Strike bus\\, tram and metro – Napoli" in ics
    assert "?lang=en" in ics
    assert client.get("/api/calendario.ics", params={"lang": "fr"}).status_code == 422


def test_preferenze_account(client):
    client.post("/api/auth/register", json={"username": "luca", "email": "luca@example.com", "password": "Prova1234"})
    tok = client.post("/api/auth/login", json={"email": "luca@example.com", "password": "Prova1234"}).json()["access_token"]
    h = {"Authorization": f"Bearer {tok}"}
    assert client.get("/api/auth/me/preferenze", headers=h).json() == {"luoghi": [], "mezzi": [], "lingua": None, "tragitti": []}
    saved = client.put("/api/auth/me/preferenze", headers=h, json={"luoghi": ["Lazio"], "mezzi": ["TPL", "Ferroviario"]}).json()
    assert saved == {"luoghi": ["Lazio"], "mezzi": ["TPL", "Ferroviario"], "lingua": None, "tragitti": []}
    # la lingua si salva e resta anche se un salvataggio successivo non la indica
    client.put("/api/auth/me/preferenze", headers=h, json={"luoghi": ["Lazio"], "mezzi": [], "lingua": "en"})
    assert client.get("/api/auth/me/preferenze", headers=h).json()["lingua"] == "en"
    assert client.put("/api/auth/me/preferenze", headers=h, json={"luoghi": [], "mezzi": [], "lingua": "fr"}).status_code == 422
    assert client.get("/api/auth/me/preferenze", headers=h).json()["luoghi"] == ["Lazio"]
