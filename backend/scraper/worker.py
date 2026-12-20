"""
Processo separato per lo spider (usato con Docker: servizio "spider").

Il server web gira con RUN_SCHEDULER=false; questo processo esegue lo spider all'avvio
e poi ogni 2 ore. Avvio manuale:  python -m scraper.worker
"""
import asyncio
import os

os.environ.setdefault("RUN_SCHEDULER", "false")

import main  # noqa: E402,F401 - crea le tabelle e applica le migrazioni
from scraper.scheduler import INTERVAL_SECONDS, run_spider_safely  # noqa: E402


async def loop() -> None:
    while True:
        await run_spider_safely()
        await asyncio.sleep(INTERVAL_SECONDS)


if __name__ == "__main__":
    asyncio.run(loop())
