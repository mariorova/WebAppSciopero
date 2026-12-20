"""
Configurazione comune dei test.

I test non usano la rete: ogni fonte viene provata su una copia salvata delle sue pagine
(cartella fixtures/). Se un sito cambia formato, aggiorna la copia e i test diranno
subito quale parser va sistemato.

Avvio:  cd backend && pytest
"""
import html
import json
import os
import sys
from pathlib import Path

import pytest

BACKEND = Path(__file__).resolve().parents[1]
FIXTURES = Path(__file__).resolve().parent / "fixtures"

# Database SQLite temporaneo e nessuno spider automatico: va fatto PRIMA di importare l'app
os.environ["DATABASE_URL"] = f"sqlite:///{BACKEND / 'tests' / '.test.db'}"
os.environ["RUN_SCHEDULER"] = "false"
os.environ.setdefault("SECRET_KEY", "chiave-solo-per-i-test")
os.environ["ADMIN_TOKEN"] = "admin-test"
sys.path.insert(0, str(BACKEND))


def fixture_text(name: str) -> str:
    return (FIXTURES / name).read_text(encoding="utf-8")


def fixture_json(name: str):
    return json.loads(fixture_text(name))


def mit_html(name: str = "mit_rows.json") -> str:
    """Ricostruisce la tabella del portale MIT dalle righe reali salvate."""
    rows = fixture_json(name)
    trs = "".join(
        '<tr data-bs-toggle="modal" ' + " ".join(f'data-{k}="{html.escape(v)}"' for k, v in r.items()) + "><td>x</td></tr>"
        for r in rows
    )
    return f"<table><tbody>{trs}</tbody></table>"


class FakeResponse:
    def __init__(self, text="", data=None):
        self.text = text
        self._data = data

    def raise_for_status(self):
        pass

    def json(self):
        return self._data


class MitSession:
    """Come il portale MIT: con il filtro stato=3 restituisce i revocati, altrimenti l'elenco in programma."""

    def __init__(self):
        self.calls = []

    def get(self, url, **kwargs):
        self.calls.append((url, kwargs))
        params = kwargs.get("params") or {}
        return FakeResponse(mit_html("mit_revoked_rows.json" if params.get("stato") == 3 else "mit_rows.json"))


class FakeSession:
    """Sostituisce requests.Session: restituisce sempre la stessa risposta."""

    def __init__(self, response: FakeResponse):
        self.response = response
        self.calls = []

    def get(self, url, **kwargs):
        self.calls.append((url, kwargs))
        return self.response


@pytest.fixture(scope="session")
def app():
    db_file = BACKEND / "tests" / ".test.db"
    if db_file.exists():
        db_file.unlink()
    import main  # noqa: WPS433 - l'import crea le tabelle nel database di test
    yield main.app
    if db_file.exists():
        db_file.unlink()


@pytest.fixture()
def client(app):
    from fastapi.testclient import TestClient
    with TestClient(app) as c:
        yield c


@pytest.fixture()
def db(app):
    from database import SessionLocal
    session = SessionLocal()
    yield session
    session.close()


@pytest.fixture()
def fake_sources(monkeypatch):
    """Sostituisce le fonti di rete con i dati salvati; i siti con browser non restituiscono nulla."""
    from scraper import companies, mit, spider

    def make(spec_key, fn):
        return spider.SourceSpec(spec_key, next(s.name for s in spider.SOURCES if s.key == spec_key), fn,
                                 browser=False,
                                 expect_items=next(s.expect_items for s in spider.SOURCES if s.key == spec_key))

    roma_future = [{
        "date": "2027-01-26T12:00:00",
        "link": "https://romamobilita.it/infomobilita/lunedi-1-febbraio-sciopero-generale-usb/",
        "title": {"rendered": "Lunedì 1 febbraio sciopero generale Usb, trasporto pubblico a rischio"},
        "content": {"rendered": "<p>Possibili disagi sull'intera rete Atac.</p>"},
    }]
    sources = [
        make("mit", lambda: mit.fetch_mit_strikes(session=MitSession())),
        make("roma", lambda: companies.parse_romamobilita(fixture_json("romamobilita.json") + roma_future)),
        make("gtt", lambda: []),  # simula un sito che ha cambiato formato
        make("trenitalia", lambda: []),
        make("anm", lambda: companies.parse_anm_rows([("VENERDI 15 GENNAIO SCIOPERO DI 4 ORE DALLE 11 ALLE 15", "05/01/2027", "x")])),
    ]
    monkeypatch.setattr(spider, "SOURCES", sources)

    async def no_browser(now_threshold):
        return {}
    monkeypatch.setattr(spider, "_collect_browser_sources", no_browser)
    return spider


