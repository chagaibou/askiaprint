import json

import pytest
import sentry_sdk
from django.db import IntegrityError, connection, transaction

from noyau.suivi.services import demarrer
from noyau.synchronisation import services as synchronisation

from .conftest import nouveau_client

ERREUR = {
    "nom": "TypeError",
    "message": "x est indéfini",
    "pile": "TypeError: x est indéfini\n    at Caisse (caisse.js:1:2)",
    "ecran": "/caisse",
    "survenue_le": "2026-12-28T10:00:00Z",
}


class Boite(sentry_sdk.transport.Transport):
    """Reçoit ce qui partirait chez Sentry."""

    def __init__(self):
        super().__init__()
        self.evenements = []

    def capture_envelope(self, envelope):
        if evenement := envelope.get_event():
            self.evenements.append(evenement)


@pytest.fixture
def sentry():
    boite = Boite()
    demarrer("https://cle@sentry.example/1", transport=boite)
    yield boite.evenements
    sentry_sdk.get_client().close()
    sentry_sdk.get_global_scope().set_client(None)


def test_une_erreur_de_telephone_arrive(askia, sentry):
    reponse = askia.api().post(
        "/api/v1/erreurs", ERREUR, format="json", headers={"User-Agent": "Tecno"}
    )
    assert reponse.status_code == 204
    (evenement,) = sentry
    assert evenement["exception"]["values"][0]["value"] == "x est indéfini"
    assert evenement["tags"]["ecran"] == "/caisse"
    assert evenement["extra"]["navigateur"] == "Tecno"
    assert "caisse.js:1:2" in evenement["extra"]["pile"]


def test_il_faut_etre_connecte(client, sentry):
    reponse = client.post("/api/v1/erreurs", ERREUR, content_type="application/json")
    assert reponse.status_code == 403
    assert sentry == []


def test_une_panne_du_serveur_arrive_sans_les_donnees(askia, sentry, monkeypatch):
    # Le client saisi est dans les variables de la fonction en panne et dans la requête.
    def en_panne(_utilisateur, operation):
        raise RuntimeError("panne")

    monkeypatch.setattr(synchronisation, "_executer", en_panne)
    askia.envoyer(nouveau_client())
    (evenement,) = sentry
    assert evenement["exception"]["values"][-1]["type"] == "RuntimeError"
    texte = json.dumps(evenement, default=str, ensure_ascii=False)
    assert "Awa" not in texte
    assert "76 00 00 00" not in texte


def test_postgresql_ne_cite_pas_la_ligne(db, sentry):
    with connection.cursor() as curseur:
        curseur.execute("CREATE TEMP TABLE essai (nom text PRIMARY KEY)")
        ajouter = "INSERT INTO essai VALUES ('Awa')"
        curseur.execute(ajouter)
        with pytest.raises(IntegrityError, match="DETAIL.*Awa") as erreur, transaction.atomic():
            curseur.execute(ajouter)
    sentry_sdk.capture_exception(erreur.value)
    (evenement,) = sentry
    valeurs = [exception["value"] for exception in evenement["exception"]["values"]]
    assert "duplicate key" in valeurs[-1]
    assert not any("Awa" in valeur for valeur in valeurs)
