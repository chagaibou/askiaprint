"""Réglages d'AskiaPrint. Tout ce qui varie d'un serveur à l'autre vient de l'environnement."""

from pathlib import Path

import environ

from noyau.suivi.services import demarrer as demarrer_suivi

env = environ.Env()
BASE_DIR = Path(__file__).resolve().parent.parent

DEBUG = env.bool("DEBUG", default=False)
SECRET_KEY = env("SECRET_KEY", default="developpement-seulement" if DEBUG else environ.Env.NOTSET)
ALLOWED_HOSTS = env.list("ALLOWED_HOSTS", default=["localhost", "127.0.0.1", "backend"])
CSRF_TRUSTED_ORIGINS = env.list("CSRF_TRUSTED_ORIGINS", default=["http://localhost:3000"])

# Les modules métier. Ajouter un module = ajouter une ligne ici (règle 1).
MODULES_METIER = [
    "modules.clients",
    "modules.catalogue",
    "modules.ventes",
    "modules.depenses",
    "modules.caisse",
    "modules.stock",
    "modules.tableau",
]

INSTALLED_APPS = [
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "rest_framework",
    "drf_spectacular",
    "procrastinate.contrib.django",
    "noyau",
    "noyau.organisations",
    "noyau.identite",
    "noyau.audit",
    "noyau.evenements",
    "noyau.synchronisation",
    "noyau.numerotation",
    *MODULES_METIER,
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "askiaprint.urls"
WSGI_APPLICATION = "askiaprint.wsgi.application"
TEMPLATES = [
    {"BACKEND": "django.template.backends.django.DjangoTemplates", "APP_DIRS": True, "OPTIONS": {}}
]

# L'application se connecte avec le rôle restreint « askiaprint_app », soumis à
# l'isolation des imprimeries. Seule la commande « migrate » utilise le propriétaire.
DATABASES = {
    "default": env.db(
        "DATABASE_URL",
        default="postgres://askiaprint_app:askiaprint_app@localhost:5432/askiaprint",
    )
}
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

AUTH_USER_MODEL = "identite.Utilisateur"
AUTH_PASSWORD_VALIDATORS = [
    {"NAME": f"django.contrib.auth.password_validation.{nom}"}
    for nom in ("MinimumLengthValidator", "CommonPasswordValidator", "NumericPasswordValidator")
]

LANGUAGE_CODE = "fr"
TIME_ZONE = "Africa/Bamako"
USE_TZ = True

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": ["rest_framework.authentication.SessionAuthentication"],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "DEFAULT_PARSER_CLASSES": ["rest_framework.parsers.JSONParser"],
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    "DEFAULT_THROTTLE_RATES": {
        "connexion": env("LIMITE_CONNEXION", default="10/min"),
        "erreurs": "60/hour",
    },
    "NUM_PROXIES": 1,
}
SPECTACULAR_SETTINGS = {
    "TITLE": "AskiaPrint",
    "VERSION": "1",
    "SERVE_INCLUDE_SCHEMA": False,
    "COMPONENT_SPLIT_REQUEST": True,
    # Ventes et Caisse partagent les mêmes modes de paiement : un seul nom dans l'API.
    "ENUM_NAME_OVERRIDES": {"ModePaiementEnum": "modules.ventes.models.ModePaiement"},
}

SESSION_COOKIE_AGE = 60 * 60 * 24 * 30
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = "Lax"

HTTPS = env.bool("HTTPS", default=not DEBUG)
if HTTPS:
    # Caddy termine le HTTPS et transmet le protocole d'origine.
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    SECURE_HSTS_SECONDS = 60 * 60 * 24 * 30

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "handlers": {"console": {"class": "logging.StreamHandler"}},
    "root": {"handlers": ["console"], "level": "INFO"},
}

# Suivi des erreurs. Sans adresse, rien n'est envoyé (développement, tests).
if SENTRY_DSN := env("SENTRY_DSN", default=""):
    demarrer_suivi(SENTRY_DSN)
