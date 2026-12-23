import uuid
from datetime import timedelta

import pytest
from django.utils import timezone
from django.utils.dateparse import parse_datetime

from modules.clients import operations as operations_clients
from modules.clients.models import Client
from noyau.audit.models import EntreeAudit
from noyau.evenements.models import Evenement
from noyau.registre import Role
from noyau.synchronisation.models import Operation

from .conftest import nouveau_client, operation


def modification(creation, version, **champs):
    return operation("client.modifier", {**creation["donnees"], "version": version, **champs})


def test_creation_de_bout_en_bout(askia):
    saisie = nouveau_client()
    reponse = askia.envoyer(saisie)

    assert reponse.status_code == 200
    assert reponse.data["resultats"] == [{"id": saisie["id"], "statut": "appliquee", "motif": ""}]
    with askia.contexte():
        client = Client.objects.get(id=saisie["donnees"]["id"])
        assert client.cree_par == askia.proprietaire
        assert client.appareil == askia.appareil
        # L'heure retenue est celle de la saisie, pas celle de l'envoi.
        assert client.cree_le == parse_datetime(saisie["cree_le"])
        assert Evenement.objects.get().type == "client.cree"
        entree = EntreeAudit.objects.get()
        assert (entree.action, entree.acteur_nom) == ("client.creer", "Patron askiatech")
        assert entree.avant is None
        assert entree.apres["nom"] == "Awa Traoré"


def test_renvoyer_la_meme_operation_ne_cree_rien_de_plus(askia):
    saisie = nouveau_client()
    premiere, seconde = askia.envoyer(saisie), askia.envoyer(saisie)
    assert premiere.data == seconde.data
    with askia.contexte():
        assert Client.objects.count() == Operation.objects.count() == Evenement.objects.count() == 1


def test_deux_modifications_hors_ligne_a_la_suite(askia):
    creation = nouveau_client()
    reponse = askia.envoyer(
        creation, modification(creation, 1, nom="Awa T."), modification(creation, 2, note="VIP")
    )
    assert [r["statut"] for r in reponse.data["resultats"]] == ["appliquee"] * 3
    with askia.contexte():
        assert Client.objects.get().version == 3


def test_conflit_de_modification_refuse_avec_un_motif(askia):
    creation = nouveau_client()
    askia.envoyer(creation, modification(creation, 1, nom="Première"))
    reponse = askia.envoyer(modification(creation, 1, nom="Seconde"))
    resultat = reponse.data["resultats"][0]
    assert resultat["statut"] == "refusee"
    assert "modifiée entre-temps" in resultat["motif"]
    with askia.contexte():
        assert Client.objects.get().nom == "Première"


@pytest.mark.parametrize(
    ("saisie", "motif"),
    [
        (nouveau_client(nom=""), "nom : "),
        (nouveau_client(version=99), "pas connue"),
        (operation("facture.creer", {}), "pas connue"),
    ],
)
def test_refus_garde_une_trace_et_ne_bloque_pas_la_suite(askia, saisie, motif):
    reponse = askia.envoyer(saisie, nouveau_client())
    premier, second = reponse.data["resultats"]
    assert premier["statut"] == "refusee"
    assert motif in premier["motif"]
    assert second["statut"] == "appliquee"
    with askia.contexte():
        assert Operation.objects.get(statut="refusee").donnees == saisie["donnees"]


def test_une_panne_arrete_le_lot_sans_perdre_l_ordre(askia, monkeypatch):
    bonne, panne, suite = nouveau_client(), nouveau_client("Panne"), nouveau_client()
    publier = operations_clients.publier

    def publier_en_panne(type_, donnees):
        if donnees["nom"] == "Panne":
            raise RuntimeError("panne simulée")
        return publier(type_, donnees)

    monkeypatch.setattr(operations_clients, "publier", publier_en_panne)
    reponse = askia.envoyer(bonne, panne, suite)
    assert [r["id"] for r in reponse.data["resultats"]] == [bonne["id"]]
    with askia.contexte():
        assert Client.objects.count() == 1

    monkeypatch.undo()
    reponse = askia.envoyer(panne, suite)
    assert [r["statut"] for r in reponse.data["resultats"]] == ["appliquee"] * 2


def test_un_operateur_ne_peut_pas_creer_de_client(askia):
    operateur = askia.employe(Role.OPERATEUR)
    resultat = askia.envoyer(nouveau_client(), utilisateur=operateur).data["resultats"][0]
    assert (resultat["statut"], resultat["motif"]) == (
        "refusee",
        "Votre rôle ne permet pas cette action.",
    )
    assert askia.api(operateur).get("/api/v1/journal").status_code == 403


def test_on_n_envoie_pas_les_operations_d_un_collegue(askia):
    reponse = askia.api(askia.employe(Role.GERANT)).post(
        "/api/v1/synchronisation/operations",
        {
            "appareil_id": str(askia.appareil.id),
            "utilisateur_id": str(askia.proprietaire.id),
            "operations": [nouveau_client()],
        },
        format="json",
    )
    assert reponse.status_code == 403


def test_appareil_d_une_autre_imprimerie_refuse(askia, autre):
    askia.appareil = autre.appareil
    assert askia.envoyer(nouveau_client()).status_code == 400


def test_une_horloge_en_avance_est_ramenee_a_maintenant(askia):
    demain = timezone.now() + timedelta(days=1)
    askia.envoyer(nouveau_client(cree_le=demain.isoformat()))
    with askia.contexte():
        assert Client.objects.get().cree_le <= timezone.now()


def test_references_completes_puis_seulement_les_nouveautes(askia):
    askia.envoyer(nouveau_client("Ancien"))
    with askia.contexte():
        Client.objects.update(modifie_le=timezone.now() - timedelta(hours=1))
    api = askia.api()
    tout = api.get("/api/v1/synchronisation/references").data
    assert [c["nom"] for c in tout["jeux"]["clients"]] == ["Ancien"]

    askia.envoyer(nouveau_client("Nouveau"))
    suite = api.get("/api/v1/synchronisation/references", {"depuis": tout["curseur"]}).data
    assert [c["nom"] for c in suite["jeux"]["clients"]] == ["Nouveau"]


def test_les_appareils_sont_numerotes_par_imprimerie(askia, autre):
    donnees = {"id": str(uuid.uuid4()), "nom": "Téléphone"}
    for _ in range(2):
        assert askia.api().post("/api/v1/appareils", donnees, format="json").data["code"] == "T2"
    assert autre.appareil.code == "T1"
