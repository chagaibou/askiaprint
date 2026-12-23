FROM python:3.13-slim
WORKDIR /app
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 UV_PROJECT_ENVIRONMENT=/venv PATH=/venv/bin:$PATH
RUN pip install --no-cache-dir uv==0.11.32
COPY pyproject.toml uv.lock ./
# En développement, compose.override.yaml vide cette option pour ajouter les outils de test.
ARG OPTIONS_UV=--no-dev
RUN uv sync --locked --no-cache $OPTIONS_UV
COPY . .
RUN useradd --system askia
USER askia
EXPOSE 8000
CMD ["gunicorn", "askiaprint.wsgi", "--bind", "0.0.0.0:8000", "--workers", "3"]
