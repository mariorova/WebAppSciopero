"""Parser delle singole fonti, provati sulle pagine reali salvate in fixtures/."""
from datetime import datetime

from conftest import FakeResponse, FakeSession, fixture_json, fixture_text, mit_html
from scraper import companies, mit


# --- MIT ---------------------------------------------------------------------

def test_mit_legge_tutte_le_righe_e_scarta_il_duplicato():
    items = mit.fetch_mit_strikes(session=FakeSession(FakeResponse(mit_html())))
    # 29 righe nel portale, una è pubblicata due volte (ANM Napoli 15/01)
    assert len(items) == 28


def test_mit_fasce_orarie_e_luoghi():
    items = mit.fetch_mit_strikes(session=FakeSession(FakeResponse(mit_html())))
    palermo = next(i for i in items if i["company"] == "AMAT DI PALERMO")
    assert palermo["start_time"] == datetime(2027, 1, 10, 9, 30)
    assert palermo["end_time"] == datetime(2027, 1, 10, 17, 30)
    assert palermo["has_time"] is True
    assert palermo["city"] == "Palermo" and palermo["region"] == "Sicilia"

    sbb = next(i for i in items if i["company"] == "SBB CARGO ITALIA" and i["start_time"].month == 1)
    assert sbb["start_time"] == datetime(2027, 1, 12, 6, 0)
    assert sbb["end_time"] == datetime(2027, 1, 13, 5, 59)

    # aeroporto senza provincia: la città si ricava dall'azienda
    napoli_apt = next(i for i in items if i["company"] == "ENAV APT NAPOLI")
    assert napoli_apt["city"] == "Napoli"


def test_mit_piu_clausole_copre_tutta_la_giornata():
    items = mit.fetch_mit_strikes(session=FakeSession(FakeResponse(mit_html())))
    cub = next(i for i in items if i["unions"] == "CUB TRASPORTI/SGB FERROVIE")
    assert cub["start_time"] == datetime(2027, 1, 19, 21, 0)
    assert cub["end_time"].date() == datetime(2027, 1, 20).date() and cub["end_time"].hour == 23
    assert cub["has_time"] is False


def test_mit_usa_il_feed_rss_se_la_tabella_e_vuota():
    feed = """<?xml version="1.0"?><rss><channel><item>
      <title>Data inizio: 15/01/2027 - Settore: Aereo - Rilevanza: Nazionale - Regione:  Italia - Provincia: Tutte</title>
      <description>
        Modalità: 24 ORE
        Data fine: 15/01/2027
        Sindacati: UILT-UIL
        Categoria: PERSONALE SOC. ENAV
      </description></item></channel></rss>"""

    class Session:
        def get(self, url, **kw):
            return FakeResponse("<html>pagina cambiata</html>" if url.endswith("/scioperi") else feed)

    items = mit.fetch_mit_strikes(session=Session())
    assert len(items) == 1 and items[0]["company"] == "ENAV" and items[0]["sector"] == "Aereo"


# --- Date negli avvisi delle aziende ---------------------------------------

def test_finestra_su_due_giorni_con_orari():
    s, e, has_time = companies.parse_strike_window(
        "E' in programma dalle 21.18 di lunedì 7 alle 21 di martedì 8 settembre uno sciopero", datetime(2026, 9, 3))
    assert (s, e, has_time) == (datetime(2026, 9, 7, 21, 18), datetime(2026, 9, 8, 21, 0), True)


def test_fascia_che_scavalca_la_mezzanotte():
    s, e, _ = companies.parse_strike_window("Dalle 20,30 alle 0,30 di oggi, sabato 27 giugno", datetime(2026, 6, 26))
    assert s == datetime(2026, 6, 27, 20, 30) and e == datetime(2026, 6, 28, 0, 30)


def test_anno_successivo_a_cavallo_di_capodanno():
    s, _, _ = companies.parse_strike_window("Venerdì 15 gennaio sciopero di 4 ore", datetime(2026, 12, 20))
    assert s.date() == datetime(2027, 1, 15).date()


def test_oggi_si_riferisce_alla_data_di_pubblicazione():
    s, _, _ = companies.parse_strike_window("Oggi sciopero generale", datetime(2026, 11, 20, 8, 0))
    assert s.date() == datetime(2026, 11, 20).date()


# --- Roma Mobilità -------------------------------------------------------

def test_roma_mobilita():
    items = companies.parse_romamobilita(fixture_json("romamobilita.json"))
    by_day = {i["start_time"].date(): i for i in items}
    # il sit-in (sciopero citato solo nel testo) non è uno sciopero
    assert all("sit-in" not in i["description"].lower() for i in items)
    # titolo riscritto in "Oggi...", data presa dall'indirizzo: ...sciopero-a-roma-il-27-...
    assert by_day[datetime(2026, 6, 27).date()]["sector"] in ("Taxi / NCC", "TPL")
    assert any(i["sector"] == "Taxi / NCC" and i["start_time"].day == 27 for i in items)
    # aggiornamento in tempo reale senza data: giorno di pubblicazione
    assert datetime(2026, 12, 4).date() in by_day
    usb = by_day[datetime(2026, 10, 19).date()]
    assert usb["start_time"].hour == 8 and usb["end_time"].hour == 12 and usb["has_time"]


# --- GTT --------------------------------------------------------------------

def test_gtt_scarta_le_smentite():
    items = companies.parse_gtt_telegram(fixture_text("gtt_telegram.html"))
    assert len(items) == 2  # "GTT non è coinvolta..." due volte: scartati
    assert all(i["start_time"].date() == datetime(2026, 11, 20).date() for i in items)
    assert all(i["city"] == "Torino" for i in items)


# --- Trenitalia ---------------------------------------------------------------

def test_trenitalia():
    items = companies.parse_trenitalia(fixture_text("trenitalia_infomobilita.html"))
    assert len(items) == 2
    nazionale = next(i for i in items if i["city"] == "Nazionale")
    assert nazionale["start_time"] == datetime(2027, 1, 19, 21, 0)
    assert nazionale["end_time"] == datetime(2027, 1, 20, 20, 59)
    sicilia = next(i for i in items if i["city"] == "Sicilia")
    assert sicilia["start_time"] == datetime(2027, 1, 29, 9, 1)


# --- ANM ----------------------------------------------------------------------

def test_anm():
    items = companies.parse_anm_rows([tuple(r) for r in fixture_json("anm_rows.json")])
    assert len(items) == 1
    assert items[0]["start_time"].date() == datetime(2026, 12, 4).date()
    assert items[0]["city"] == "Napoli"


# --- ATM e Trenord --------------------------------------------------------------

def test_atm_usa_la_data_di_pubblicazione_del_titolo():
    items = companies.parse_atm_notices(
        ["Sciopero di 24 ore venerdì 8 gennaio - 18/12", "Lavori sulla linea M2 - 18/12"],
        today=datetime(2026, 12, 20),
    )
    assert len(items) == 1
    assert items[0]["start_time"].date() == datetime(2027, 1, 8).date()


def test_trenord():
    items = companies.parse_trenord_lines(
        ["Sciopero del personale Trenord dalle 21 del 19 alle 21 del 20 gennaio", "Lavori a Milano Lambrate"],
        today=datetime(2027, 1, 10),
    )
    assert len(items) == 1 and items[0]["start_time"] == datetime(2027, 1, 19, 21, 0)
