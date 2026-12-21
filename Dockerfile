FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
COPY scripts scripts
COPY apps/__init__.py apps/
COPY apps/api apps/api
COPY alembic.ini .
COPY migrations migrations
RUN pip install --no-cache-dir -r requirements.txt
CMD ["sh","-c","alembic upgrade head && python -m apps.api.store && exec uvicorn apps.api.main:app --host 0.0.0.0 --port ${PORT:-8137} --no-access-log"]
