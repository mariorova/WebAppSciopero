"""Fasce di garanzia, scioperi revocati e aggiornamenti delle aziende."""
import asyncio
from datetime import datetime

from conftest import MitSession
from guarantees import guarantees_for, is_holiday
from scraper import mit


def item(**kw):
    base = {
        "citta": "Milano", "provincia": "Milano", "regione": "Lombardia", "settore": "TPL",
        "azienda": "ATM DI MILANO", "categoria": "PERSONALE SOC. ATM DI MILANO", "modalita": "24 ORE",
        "note": None, "descrizione": "", "rilevanza": "Locale", "entity": "atm", "revocato": False,
        "orario_definito": False,
        "data_inizio_dt": datetime(2027, 1, 15), "data_fine_dt": datetime(2027, 1, 15, 23, 59),
    }
    base.update(kw)
    return base


# ---------------------------------------------------------------- fasce di garanzia

def test_fasce_atm_in_un_giorno_feriale():
    g = guarantees_for(item())
    assert g["giorno"] == "feriale" and not g["senza_fasce"]
    assert g["enti"][0]["ente"] == "ATM Milano"
    assert g["enti"][0]["fasce"] == ["Inizio servizio – 8:45", "15:00 – 18:00"]


def test_fasce_atac_e_gtt():
    atac = guarantees_for(item(citta="Roma", provincia="Roma", regione="Lazio", azienda=None, entity="atac"))
    assert atac["enti"][0]["fasce"] == ["Inizio servizio – 8:29", "17:00 – 19:59"]
    gtt = guarantees_for(item(citta="Torino", provincia="Torino", regione="Piemonte", azienda="GTT", entity="gtt"))
    assert gtt["enti"][0]["fasce"] == ["6:00 – 9:00", "12:00 – 15:00"]
    assert gtt["enti"][0]["altre"][0]["fasce"] == ["Inizio servizio – 8:00", "14:30 – 17:30"]


def test_sciopero_breve_fuori_dalle_fasce_non_le_mostra():
    # ANM 4 ore dalle 11 alle 15: nessuna fascia coinvolta
    g = guarantees_for(item(citta="Napoli", provincia="Napoli", regione="Campania", azienda="ANM DI NAPOLI",
                            entity="anm", orario_definito=True,
                            data_inizio_dt=datetime(2027, 1, 15, 11), data_fine_dt=datetime(2027, 1, 15, 15)))
    assert g is None


def test_altra_azienda_nella_stessa_citta_non_usa_le_fasce_atm():
    g = guarantees_for(item(azienda="AUTOGUIDOVIE", categoria="PERSONALE SOC. AUTOGUIDOVIE", entity=""))
    assert g is None


def test_festivo_tpl_mostra_solo_la_nota():
    domenica = datetime(2027, 1, 17)
    g = guarantees_for(item(data_inizio_dt=domenica, data_fine_dt=domenica.replace(hour=23, minute=59)))
    assert g["giorno"] == "festivo"
    assert g["enti"][0]["fasce"] == [] and "festivi" in g["enti"][0]["nota"]


def test_treni_dalle_21_alle_21_usa_il_giorno_principale():
    g = guarantees_for(item(citta="Nazionale", provincia=None, regione=None, settore="Ferroviario", azienda=None,
                            entity="", rilevanza="Nazionale", orario_definito=True,
                            data_inizio_dt=datetime(2027, 1, 16, 21), data_fine_dt=datetime(2027, 1, 17, 20, 59)))
    # il 17 gennaio 2027 è domenica: fasce festive di Trenitalia
    assert g["giorno"] == "festivo"
    enti = {e["ente"]: e for e in g["enti"]}
    assert enti["Trenitalia regionale"]["fasce"] == ["7:00 – 10:00", "18:00 – 21:00"]
    assert {"Trenord", "Italo"} <= set(enti)


def test_aereo_e_sciopero_generale_nazionale():
    aereo = guarantees_for(item(settore="Aereo", entity="enav", azienda="ENAV"))
    assert aereo["enti"][0]["fasce"] == ["7:00 – 10:00", "18:00 – 21:00"]
    generale = guarantees_for(item(citta="Nazionale", provincia=None, regione=None, settore="Sciopero Generale",
                                   azienda=None, entity="", rilevanza="Nazionale"))
    names = [e["ente"] for e in generale["enti"]]
    assert {"ATM Milano", "ATAC Roma", "GTT Torino", "ANM Napoli", "Trenitalia regionale"} <= set(names)


def test_tpl_limitato_alle_aziende_in_nota():
    base = dict(citta="Nazionale", provincia=None, regione=None, settore="Plurisettoriale", azienda=None, entity="",
                rilevanza="Nazionale", categoria="PERSONALE IMPRESE CHE SVOLGONO ATTIVITA' FERROVIARIA")
    senza = guarantees_for(item(**base, note="*PER TPL SOCC. FER. SUD EST, SAD, EAV"))
    assert not {"ATM Milano", "ATAC Roma", "GTT Torino", "ANM Napoli"} & {e["ente"] for e in senza["enti"]}
    con_gtt = guarantees_for(item(**base, note="*PER TPL SOCC. FER. SUD EST, GTT, SAD"))
    assert "GTT Torino" in {e["ente"] for e in con_gtt["enti"]}


def test_manutenzione_della_rete_non_mostra_le_fasce_dei_treni():
    g = guarantees_for(item(citta="Nazionale", settore="Ferroviario", azienda="RFI IMPIANTI MANUTENZIONE INFRASTRUTTURE",
                            entity="rfi", rilevanza="Nazionale"))
    assert g is None


def test_sciopero_senza_fasce_segnalato():
    g = guarantees_for(item(modalita="24 ORE SENZA FASCE DI GARANZIA"))
    assert g["senza_fasce"]


def test_festivita():
    assert is_holiday(datetime(2027, 3, 29).date())   # Lunedì dell'Angelo 2027
    assert is_holiday(datetime(2026, 12, 8).date())
    assert not is_holiday(datetime(2027, 1, 16).date())  # sabato: feriale


# ---------------------------------------------------------------- revocati

def test_mit_legge_anche_i_revocati():
    items = mit.fetch_mit_strikes(session=MitSession())
    revoked = [i for i in items if i["status"] == "revocato"]
    assert len(revoked) == 1
    assert revoked[0]["start_time"] == datetime(2027, 1, 21, 21, 0) or revoked[0]["start_time"].date() == datetime(2027, 1, 21).date()
    assert all(i["status"] == "programmato" for i in items if i not in revoked)


def test_api_revocato_e_calendario(client, fake_sources):
    asyncio.run(fake_sources.run_spider())
    results = client.get("/api/scioperi").json()["results"]
    revocati = [r for r in results if r["revocato"]]
    assert len(revocati) == 1 and revocati[0]["fasce_garanzia"] is None
    assert not any(r["revocato"] for r in client.get("/api/scioperi", params={"includi_revocati": False}).json()["results"])
    ics = client.get("/api/calendario.ics").text
    assert "STATUS:CANCELLED" in ics and "REVOCATO" in ics


def test_revoca_aggiorna_lo_stesso_sciopero(app, fake_sources, db, monkeypatch):
    """Quando il MIT revoca uno sciopero, il record resta lo stesso (stesso ID) e cambia solo lo stato."""
    from models.strike import Strike
    asyncio.run(fake_sources.run_spider())
    target = next(s for s in db.query(Strike).all() if s.company == "ANM DI NAPOLI" and s.status == "programmato")
    old_id = target.id

    original = mit.build_item

    def revoke_anm(row):
        if "ANM" in row.get("categoria", ""):
            row = {**row, "stato": "Revocato (include le azioni di revoca, sospensione e differimento)"}
        return original(row)
    monkeypatch.setattr(mit, "build_item", revoke_anm)
    asyncio.run(fake_sources.run_spider())
    db.expire_all()
    assert db.get(Strike, old_id).status == "revocato"


# ---------------------------------------------------------------- aggiornamenti delle aziende

def test_aggiornamenti_agganciati_allo_sciopero_ufficiale(client, fake_sources):
    asyncio.run(fake_sources.run_spider())
    results = client.get("/api/scioperi").json()["results"]
    anm = next(r for r in results if r["azienda"] == "ANM DI NAPOLI" and r["ufficiale"])
    assert anm["aggiornamenti"] and anm["aggiornamenti"][0]["fonte"] == "ANM Napoli"
    assert anm["aggiornamenti"][0]["pubblicato"].startswith("2027-01-05")
    # la scheda singola ha gli stessi aggiornamenti
    detail = client.get(f"/api/scioperi/{anm['id_sciopero']}").json()
    assert detail["aggiornamenti"] == anm["aggiornamenti"]


def test_in_diretta_solo_con_avvisi_del_giorno():
    from routers.strikes import _is_live
    strike = {"data_inizio_dt": datetime(2027, 2, 1), "data_fine_dt": datetime(2027, 2, 1, 23, 59), "revocato": False}
    morning = [{"pubblicato": "2027-02-01T08:40:00"}]
    days_before = [{"pubblicato": "2027-01-26T12:00:00"}]
    assert _is_live(strike, morning, datetime(2027, 2, 1, 10))
    assert not _is_live(strike, days_before, datetime(2027, 2, 1, 10))
    assert not _is_live(strike, morning, datetime(2027, 2, 3))


def test_fasce_in_inglese():
    g = guarantees_for(item(), "en")
    assert g["enti"][0]["ente"] == "ATM Milan"
    assert g["enti"][0]["fasce"] == ["Start of service – 8:45", "15:00 – 18:00"]
    domenica = datetime(2027, 1, 17)
    festivo = guarantees_for(item(data_inizio_dt=domenica, data_fine_dt=domenica.replace(hour=23, minute=59)), "en")
    assert "public holidays" in festivo["enti"][0]["nota"]


def test_api_in_inglese(client, fake_sources):
    asyncio.run(fake_sources.run_spider())
    rows = client.get("/api/scioperi", params={"lang": "en"}).json()["results"]
    with_g = [r for r in rows if r["fasce_garanzia"]]
    assert with_g and all("Inizio servizio" not in str(r["fasce_garanzia"]) for r in with_g)
