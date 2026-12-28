"""Suivi des erreurs : Sentry reçoit les pannes, pas les données des imprimeries."""

import logging
import re

import sentry_sdk
from sentry_sdk.integrations.logging import LoggingIntegration

journal = logging.getLogger(__name__)

# Rien de ce que les personnes saisissent : ni corps de requête, ni variables, ni valeurs SQL.
DONNEES_ENVOYEES = {
    "user_info": False,
    "cookies": {"mode": "off"},
    "http_headers": {"request": {"mode": "off"}},
    "http_bodies": [],
    "url_query_params": {"mode": "off"},
    "database_query_data": False,
    "queues": False,
    "stack_frame_variables": False,
}


def _sans_donnees(evenement: dict, _indice: dict) -> dict:
    """PostgreSQL cite la ligne en cause après « DETAIL » : on coupe avant."""
    for exception in evenement.get("exception", {}).get("values", []):
        exception["value"] = (exception.get("value") or "").split("\nDETAIL:")[0]
    return evenement


def demarrer(dsn: str, **options) -> None:
    # Une opération ou une tâche en panne n'arrête pas le programme : elle est notée « ERROR »
    # dans le journal, et c'est ce qui la signale. Le reste du journal ne part pas.
    journal_en_erreur = LoggingIntegration(level=None, event_level=logging.ERROR)
    sentry_sdk.init(
        dsn=dsn,
        data_collection=DONNEES_ENVOYEES,
        before_send=_sans_donnees,
        integrations=[journal_en_erreur],
        **options,
    )


def signaler_erreur_application(
    *, nom: str, message: str, pile: str, ecran: str, survenue_le, navigateur: str
) -> None:
    """Transmet une erreur arrivée sur un téléphone ou un ordinateur."""
    journal.warning("Erreur dans l'application, écran %s : %s: %s", ecran, nom, message)
    sentry_sdk.capture_event(
        {
            "level": "error",
            "logger": "application",
            "exception": {"values": [{"type": nom, "value": message}]},
            "tags": {"source": "application", "ecran": ecran},
            "extra": {
                "pile": pile,
                "navigateur": navigateur,
                "survenue_le": survenue_le.isoformat(),
            },
            # La même erreur sur dix téléphones ne fait qu'une alerte.
            "fingerprint": ["application", nom, re.sub(r"\d+", "N", message)],
        }
    )
