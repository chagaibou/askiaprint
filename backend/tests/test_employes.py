import uuid

import pytest
from rest_framework.test import APIClient

from noyau.audit.models import EntreeAudit
from noyau.identite.models import Utilisateur
from noyau.registre import Role

from .conftest import MOT_DE_PASSE, nouveau_client
from .test_identite import connexion

EMPLOYES = "/api/v1/employes"
AWA = {"nom": "Awa Traoré", "identifiant": "76 12 34 56", "role": "vendeur"}
REFUS_ROLE = "Votre rôle ne permet pas cette action."


def ajouter(imprimerie, **champs):
    reponse = imprimerie.api().post(EMPLOYES, {**AWA, **champs}, format="json")
    assert reponse.status_code == 201, reponse.data
    return reponse.data["employe"], reponse.data["mot_de_passe"]


def changer(client, **champs):
    client.credentials(HTTP_X_CSRFTOKEN=client.cookies["csrftoken"].value)
    return client.post("/api/v1/moi/mot-de-passe", champs, format="json")


def test_ajouter_un_employe_puis_sa_premiere_connexion(askia):
    employe, provisoire = ajouter(askia)
    assert employe["identifiant"] == "76123456"
    assert (employe["actif"], employe["mot_de_passe_provisoire"]) == (True, True)

    client, reponse = connexion("76.12.34.56", provisoire)
    assert reponse.data["mot_de_passe_provisoire"] is True
    # Rien d'autre n'est possible avant d'avoir choisi son mot de passe.
    assert client.get("/api/v1/moi").status_code == 200
    assert client.get("/api/v1/synchronisation/references").status_code == 403

    assert "nouveau" in changer(client, nouveau=provisoire).data
    assert "nouveau" in changer(client, nouveau="12345678").data
    reponse = changer(client, nouveau="papier-bleu-7")
    assert (reponse.status_code, reponse.data["mot_de_passe_provisoire"]) == (200, False)
    assert client.get("/api/v1/synchronisation/references").status_code == 200
    assert connexion("76123456", provisoire)[1].status_code == 403
    assert connexion("76123456", "papier-bleu-7")[1].status_code == 200


def test_un_mot_de_passe_provisoire_garde_les_saisies_au_lieu_de_les_refuser(askia):
    gerant = askia.employe(Role.GERANT)
    gerant.mot_de_passe_provisoire = True
    gerant.save()
    assert askia.envoyer(nouveau_client(), utilisateur=gerant).status_code == 403


def test_le_vendeur_voit_la_vente_et_la_caisse_seulement(askia):
    permissions = askia.api(askia.employe(Role.VENDEUR)).get("/api/v1/moi").data["permissions"]
    assert permissions == [
        "caisse.cloturer",
        "caisse.ouvrir",
        "caisse.voir",
        "catalogue.voir",
        "ventes.annuler",
        "ventes.creer",
        "ventes.voir",
    ]


def test_changer_son_mot_de_passe_demande_l_ancien_et_deconnecte_ailleurs(askia):
    ici, _ = connexion("askiatech@test")
    ailleurs, _ = connexion("askiatech@test")
    assert "ancien" in changer(ici, nouveau="papier-bleu-7").data
    assert "ancien" in changer(ici, ancien="faux", nouveau="papier-bleu-7").data
    assert changer(ici, ancien=MOT_DE_PASSE, nouveau="papier-bleu-7").status_code == 200
    assert ici.get("/api/v1/moi").status_code == 200
    assert ailleurs.get("/api/v1/moi").status_code == 403


def test_modifier_un_employe(askia):
    employe, _ = ajouter(askia)
    chemin = f"{EMPLOYES}/{employe['id']}"
    reponse = askia.api().put(chemin, {**AWA, "role": "gerant"}, format="json")
    assert (reponse.status_code, reponse.data["role"]) == (200, "gerant")
    with askia.contexte():
        entree = EntreeAudit.objects.get(action="employe.modifier")
        assert (entree.avant["role"], entree.apres["role"]) == ("vendeur", "gerant")
        assert entree.apres["employe"] == "Awa Traoré"


def test_desactiver_deconnecte_et_garde_le_compte(askia):
    employe, _ = ajouter(askia)
    compte = Utilisateur.objects.get(id=employe["id"])
    api, activation = askia.api(compte), f"{EMPLOYES}/{employe['id']}/activation"
    assert api.get("/api/v1/moi").status_code == 200
    askia.api().post(activation, {"actif": False}, format="json")
    assert api.get("/api/v1/moi").status_code == 403
    assert [e["actif"] for e in askia.api().get(EMPLOYES).data] == [True, False]
    askia.api().post(activation, {"actif": True}, format="json")
    assert api.get("/api/v1/moi").status_code == 200


def test_mot_de_passe_oublie(askia):
    gerant = askia.employe(Role.GERANT)
    ancienne = askia.api(gerant)
    reponse = askia.api().post(f"{EMPLOYES}/{gerant.id}/mot-de-passe")
    assert reponse.data["employe"]["mot_de_passe_provisoire"] is True
    assert ancienne.get("/api/v1/moi").status_code == 403
    connecte = connexion(gerant.identifiant, reponse.data["mot_de_passe"])[1]
    assert connecte.data["mot_de_passe_provisoire"] is True


def test_le_mot_de_passe_n_est_jamais_dans_le_journal(askia):
    employe, provisoire = ajouter(askia)
    nouveau = askia.api().post(f"{EMPLOYES}/{employe['id']}/mot-de-passe").data["mot_de_passe"]
    journal = str(askia.api().get("/api/v1/journal").data)
    assert "employe.mot_de_passe" in journal
    assert provisoire not in journal and nouveau not in journal


def test_le_proprietaire_ne_peut_pas_se_bloquer(askia):
    api, moi = askia.api(), askia.proprietaire
    fiche = {"nom": moi.nom, "identifiant": moi.identifiant, "role": "gerant"}
    chemin = f"{EMPLOYES}/{moi.id}"
    assert api.put(chemin, fiche, format="json").status_code == 400
    assert api.post(f"{chemin}/activation", {"actif": False}, format="json").status_code == 400
    assert api.post(f"{chemin}/mot-de-passe").status_code == 400
    fiche = {**fiche, "role": "proprietaire", "nom": "Nouveau nom"}
    assert api.put(chemin, fiche, format="json").data["nom"] == "Nouveau nom"


@pytest.mark.parametrize("role", [Role.GERANT, Role.VENDEUR, Role.OPERATEUR])
def test_seul_le_proprietaire_gere_les_employes(askia, role):
    api = askia.api(askia.employe(role))
    chemin = f"{EMPLOYES}/{askia.proprietaire.id}"
    for reponse in (
        api.get(EMPLOYES),
        api.post(EMPLOYES, AWA, format="json"),
        api.put(chemin, AWA, format="json"),
        api.post(f"{chemin}/activation", {"actif": False}, format="json"),
        api.post(f"{chemin}/mot-de-passe"),
    ):
        assert (reponse.status_code, reponse.data["detail"]) == (403, REFUS_ROLE)
    assert APIClient().get(EMPLOYES).status_code == 403


def test_une_imprimerie_ne_touche_pas_les_employes_d_une_autre(askia, autre):
    employe, _ = ajouter(askia)
    chemin, api = f"{EMPLOYES}/{employe['id']}", autre.api()
    assert [e["nom"] for e in api.get(EMPLOYES).data] == ["Patron autre"]
    assert api.put(chemin, AWA, format="json").status_code == 404
    assert api.post(f"{chemin}/activation", {"actif": False}, format="json").status_code == 404
    assert api.post(f"{chemin}/mot-de-passe").status_code == 404
    assert api.post(f"{EMPLOYES}/{uuid.uuid4()}/mot-de-passe").status_code == 404


def test_saisies_refusees(askia):
    ajouter(askia)
    autre_compte, _ = ajouter(askia, nom="Issa", identifiant="issa@exemple.ml")
    api = askia.api()
    for champs in (
        {"identifiant": "76123456"},
        {"identifiant": "7612"},
        {"identifiant": "awa"},
        {"identifiant": "awa@"},
        {"nom": "  "},
        {"role": "patron"},
    ):
        reponse = api.post(EMPLOYES, {**AWA, **champs}, format="json")
        assert (reponse.status_code, list(reponse.data)) == (400, list(champs))
    reponse = api.put(f"{EMPLOYES}/{autre_compte['id']}", AWA, format="json")
    assert "déjà" in reponse.data["identifiant"][0]


def test_un_compte_d_avant_la_normalisation_se_connecte_toujours(askia):
    Utilisateur.objects.filter(id=askia.proprietaire.id).update(identifiant="66 00 00 00")
    assert connexion("66 00 00 00")[1].status_code == 200
