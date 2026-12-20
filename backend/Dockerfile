# Immagine unica per il server web (uvicorn) e per lo spider (python -m scraper.worker)
FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PLAYWRIGHT_BROWSERS_PATH=/ms-playwright

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt \
    # Chromium serve alle fonti con siti dinamici (ATM, Trenord, ANM)
    && playwright install --with-deps chromium \
    && rm -rf /var/lib/apt/lists/*

COPY . .

RUN useradd --create-home app && chown -R app /app /ms-playwright
USER app

EXPOSE 8000
# --proxy-headers: dietro nginx l'IP del visitatore arriva da X-Forwarded-For (serve al limite di richieste)
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers", "--forwarded-allow-ips", "*"]
