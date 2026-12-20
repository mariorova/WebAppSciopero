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


def mit_html() -> str:
    """Ricostruisce la tabella del portale MIT dalle righe reali salvate."""
    rows = fixture_json("mit_rows.json")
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
