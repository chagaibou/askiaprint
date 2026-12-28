import pytest
from rest_framework.test import APIClient

from noyau.audit.models import EntreeAudit
from noyau.registre import Role

from .conftest import MOT_DE_PASSE


def connexion(identifiant, mot_de_passe=MOT_DE_PASSE):
    client = APIClient(enforce_csrf_checks=True)
    reponse = client.post(
        "/api/v1/connexion",
        {"identifiant": identifiant, "mot_de_passe": mot_de_passe},
        format="json",
    )
    return client, reponse


def test_connexion_renvoie_le_profil_et_laisse_une_trace(askia):
    client, reponse = connexion(" AskiaTech@test ")
    assert reponse.status_code == 200
    assert reponse.data["organisation"]["nom"] == "askiatech"
    assert reponse.data["modules"] == [
        "clients",
        "catalogue",
        "ventes",
        "depenses",
        "caisse",
        "stock",
        "tableau",
    ]
    assert "audit.voir" in reponse.data["permissions"]
    assert [b["nom"] for b in reponse.data["boutiques"]] == ["Boutique principale"]
    assert client.get("/api/v1/moi").data == reponse.data
    with askia.contexte():
        assert EntreeAudit.objects.get().action == "session.ouvrir"


def test_mauvais_mot_de_passe(askia):
    _, reponse = connexion("askiatech@test", "faux")
    assert reponse.status_code == 403
    assert connexion("inconnu", "faux")[1].data == reponse.data


def test_les_essais_de_connexion_sont_limites(askia):
    codes = [connexion("askiatech@test", "faux")[1].status_code for _ in range(11)]
    assert codes[-1] == 429


def test_compte_desactive(askia):
    askia.proprietaire.is_active = False
    askia.proprietaire.save()
    assert connexion("askiatech@test")[1].status_code == 403


def test_le_jeton_csrf_est_exige_apres_connexion(askia):
    client, _ = connexion("askiatech@test")
    assert client.post("/api/v1/deconnexion").status_code == 403
    jeton = client.cookies["csrftoken"].value
    assert client.post("/api/v1/deconnexion", HTTP_X_CSRFTOKEN=jeton).status_code == 204
    assert client.get("/api/v1/moi").status_code == 403


@pytest.mark.parametrize(
    "chemin", ["moi", "journal", "clients/", "catalogue/", "ventes/", "synchronisation/references"]
)
def test_tout_exige_une_connexion(chemin):
    assert APIClient().get(f"/api/v1/{chemin}").status_code == 403


def test_les_permissions_suivent_le_role(askia):
    permissions = askia.api(askia.employe(Role.OPERATEUR)).get("/api/v1/moi").data["permissions"]
    assert permissions == ["catalogue.consulter", "catalogue.voir", "clients.voir"]


def test_le_journal_montre_les_actions(askia):
    connexion("askiatech@test")
    page = askia.api().get("/api/v1/journal").data
    assert page["suivante"] is None
    assert [e["action"] for e in page["entrees"]] == ["session.ouvrir"]
