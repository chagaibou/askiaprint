import uuid
from datetime import timedelta

import pytest
from django.core.cache import cache
from django.db import connection
from django.utils import timezone
from rest_framework.test import APIClient

from noyau.contexte import ouvrir_contexte
from noyau.identite.models import Utilisateur
from noyau.identite.services import enregistrer_appareil
from noyau.management.commands.creer_imprimerie import creer_imprimerie
from noyau.management.commands.preparer_base import accorder_les_droits
from noyau.registre import Role
from noyau.securite import ROLE_APPLICATION

MOT_DE_PASSE = "encre-cyan-42"


@pytest.fixture(scope="session")
def django_db_setup(django_db_setup, django_db_blocker):
    with django_db_blocker.unblock(), connection.cursor() as curseur:
        curseur.execute("SELECT 1 FROM pg_roles WHERE rolname = %s", [ROLE_APPLICATION])
        if not curseur.fetchone():
            curseur.execute(f"CREATE ROLE {ROLE_APPLICATION} NOLOGIN")
        accorder_les_droits(curseur)


@pytest.fixture(autouse=True)
def role_restreint(db):
    """Les tests tournent avec le même rôle limité que l'application réelle."""
    cache.clear()
    with connection.cursor() as curseur:
        curseur.execute(f"SET ROLE {ROLE_APPLICATION}")
    yield
    with connection.cursor() as curseur:
        curseur.execute("RESET ROLE")


class Imprimerie:
    """Une imprimerie de test avec son propriétaire et un appareil."""

    def __init__(self, nom):
        self.organisation = creer_imprimerie(nom, f"{nom}@test", f"Patron {nom}", MOT_DE_PASSE)
        self.proprietaire = Utilisateur.objects.get(identifiant=f"{nom}@test")
        with self.contexte():
            self.appareil = enregistrer_appareil(uuid.uuid4(), "Comptoir")

    def contexte(self, **details):
        return ouvrir_contexte(self.organisation.id, **details)

    def employe(self, role):
        return Utilisateur.objects.create_user(
            f"{role}-{uuid.uuid4()}",
            MOT_DE_PASSE,
            nom=Role(role).label,
            role=role,
            organisation=self.organisation,
        )

    def api(self, utilisateur=None):
        client = APIClient()
        client.force_login(utilisateur or self.proprietaire)
        return client

    def envoyer(self, *operations, utilisateur=None):
        utilisateur = utilisateur or self.proprietaire
        return self.api(utilisateur).post(
            "/api/v1/synchronisation/operations",
            {
                "appareil_id": str(self.appareil.id),
                "utilisateur_id": str(utilisateur.id),
                "operations": list(operations),
            },
            format="json",
        )


def operation(type_, donnees, **champs):
    return {
        "id": str(uuid.uuid4()),
        "type": type_,
        "version": 1,
        "donnees": donnees,
        "cree_le": (timezone.now() - timedelta(hours=2)).isoformat(),
        **champs,
    }


def nouveau_client(nom="Awa Traoré", **champs):
    return operation(
        "client.creer",
        {"id": str(uuid.uuid4()), "nom": nom, "telephone": "76 00 00 00", "note": ""},
        **champs,
    )


@pytest.fixture
def askia():
    return Imprimerie("askiatech")


@pytest.fixture
def autre():
    return Imprimerie("autre")
