import uuid
from datetime import timedelta

import pytest
from django.core.management import call_command
from django.db import transaction
from django.utils import timezone

from modules.caisse.models import Mouvement, Moyen
from modules.depenses.models import Annulation, Depense, Origine
from noyau.audit.models import EntreeAudit
from noyau.evenements.models import Evenement
from noyau.organisations.models import Boutique, ModuleActif
from noyau.registre import Role

from .conftest import operation
from .test_caisse import caisses, cloture, il_y_a, lignes, ouverture
from .test_ventes import resultats

APPLIQUEE = ("appliquee", "")


def nouvelle_depense(imprimerie, montant=5_000, cree_le=None, **champs):
    with imprimerie.contexte():
        boutique_id = str(Boutique.objects.get().id)
    donnees = {
        "id": str(uuid.uuid4()),
        "boutique_id": boutique_id,
        "categorie": "toner",
        "origine": "especes",
        "montant": montant,
        "description": "",
        **champs,
    }
    return operation("depense.creer", donnees, cree_le=cree_le or il_y_a(hours=2))


def annulation(depense, motif="Erreur de montant", **champs):
    return operation("depense.annuler", {"id": depense["donnees"]["id"], "motif": motif}, **champs)


def depenses(imprimerie, depuis=None):
    parametres = {"depuis": depuis} if depuis else {}
    reponse = imprimerie.api().get("/api/v1/synchronisation/references", parametres)
    return reponse.data["jeux"]["depenses"]


def du_mois(imprimerie, jour, utilisateur=None):
    return imprimerie.api(utilisateur).get("/api/v1/depenses/", {"mois": jour})


def types_annonces(imprimerie):
    with imprimerie.contexte():
        return list(Evenement.objects.order_by("publie_le").values_list("type", flat=True))


def test_un_achat_et_une_remise_ne_sont_plus_un_manque(askia):
    caisse = ouverture(askia, 50_000, cree_le=il_y_a(hours=8))
    toner = nouvelle_depense(askia, 15_000, description="Toner noir")
    remise = nouvelle_depense(askia, 20_000, categorie="remise")
    transport = nouvelle_depense(askia, 1_000, categorie="transport", origine="orange_money")
    envoi = askia.envoyer(
        caisse, toner, remise, transport, cloture(caisse, 15_000, cree_le=il_y_a(hours=1))
    )
    assert resultats(envoi) == [APPLIQUEE] * 5

    [lue] = caisses(askia)
    assert lignes(lue, "attendu") == {"especes": 15_000, "orange_money": -1_000, "moov_money": 0}
    assert lignes(lue, "sorti") == {"especes": 35_000, "orange_money": 1_000, "moov_money": 0}
    assert lignes(lue, "ecart")["especes"] == 0

    lues = {x["id"]: x for x in depenses(askia)}
    lue = lues[toner["donnees"]["id"]]
    assert (lue["montant"], lue["description"]) == (15_000, "Toner noir")
    assert (lue["par"], lue["annulation"]) == ("Patron askiatech", None)
    with askia.contexte():
        annonce = Evenement.objects.filter(type="depense.validee").earliest("publie_le")
        assert annonce.donnees == {k: v for k, v in lue.items() if k != "expire_le"}
        assert EntreeAudit.objects.filter(action="depense.creer").count() == 3


def test_une_remise_a_sa_propre_annonce(askia):
    """Sinon les futures marges prendraient la recette du jour pour une charge."""
    remise = nouvelle_depense(askia, categorie="remise")
    depense = nouvelle_depense(askia)
    askia.envoyer(remise, annulation(remise), depense, annulation(depense))
    assert types_annonces(askia) == [
        "remise.validee",
        "remise.annulee",
        "depense.validee",
        "depense.annulee",
    ]


def test_payer_hors_caisse_ne_touche_pas_la_caisse(askia):
    depense = nouvelle_depense(askia, categorie="loyer", origine="hors_caisse")
    askia.envoyer(ouverture(askia, cree_le=il_y_a(hours=8)), depense, annulation(depense))
    assert lignes(caisses(askia)[0], "attendu")["especes"] == 10_000
    with askia.contexte():
        assert not Mouvement.objects.exists()
    assert types_annonces(askia)[1:] == ["depense.validee", "depense.annulee"]


def test_annuler_remet_l_argent_dans_la_caisse(askia):
    depense = nouvelle_depense(askia, cree_le=il_y_a(hours=6))
    askia.envoyer(ouverture(askia, cree_le=il_y_a(hours=8)), depense)
    assert lignes(caisses(askia)[0], "attendu")["especes"] == 5_000

    depuis = timezone.now().isoformat()
    assert resultats(askia.envoyer(annulation(depense))) == [APPLIQUEE]
    [caisse] = caisses(askia, depuis)
    assert (lignes(caisse, "attendu")["especes"], lignes(caisse, "sorti")["especes"]) == (10_000, 0)
    # La dépense annulée repart vers les appareils, avec son motif.
    [lue] = depenses(askia, depuis)
    assert (lue["annulation"]["motif"], lue["annulation"]["par"]) == (
        "Erreur de montant",
        "Patron askiatech",
    )
    [(statut, motif)] = resultats(askia.envoyer(annulation(depense)))
    assert (statut, motif) == ("refusee", "Cette dépense est déjà annulée.")


def test_une_depense_recue_apres_la_cloture_corrige_l_ecart(askia):
    caisse = ouverture(askia, cree_le=il_y_a(hours=8))
    askia.envoyer(caisse, cloture(caisse, 7_000, cree_le=il_y_a(hours=1)))
    assert lignes(caisses(askia)[0], "ecart")["especes"] == -3_000
    askia.envoyer(nouvelle_depense(askia, 3_000, cree_le=il_y_a(hours=4)))
    [lue] = caisses(askia)
    assert lignes(lue, "ecart")["especes"] == 0
    assert lue["arrives_apres_cloture"] == {"nombre": 1, "montant": -3_000}


@pytest.mark.parametrize(
    ("champs", "motif"),
    [
        ({"montant": 0}, "montant"),
        ({"categorie": "autre", "description": "  "}, "à quoi l'argent a servi"),
        ({"categorie": "remise", "origine": "hors_caisse"}, "vient forcément de la caisse"),
        ({"boutique_id": str(uuid.uuid4())}, "boutique n'existe pas"),
    ],
)
def test_depenses_refusees(askia, champs, motif):
    [(statut, recu)] = resultats(askia.envoyer(nouvelle_depense(askia, **champs)))
    assert statut == "refusee"
    assert motif in recu
    assert depenses(askia) == []


def test_la_meme_depense_ne_compte_qu_une_fois(askia):
    depense = nouvelle_depense(askia)
    askia.envoyer(depense)
    askia.envoyer(depense)
    [(statut, motif)] = resultats(askia.envoyer({**depense, "id": str(uuid.uuid4())}))
    assert (statut, motif) == ("refusee", "Cette dépense existe déjà.")
    with askia.contexte():
        assert [m.montant for m in Mouvement.objects.all()] == [-5_000]


def test_qui_peut_noter_une_depense(askia):
    gerant, operateur = askia.employe(Role.GERANT), askia.employe(Role.OPERATEUR)
    depense = nouvelle_depense(askia)
    refus = ("refusee", "Votre rôle ne permet pas cette action.")
    assert resultats(askia.envoyer(depense, utilisateur=operateur)) == [refus]
    depense["id"] = str(uuid.uuid4())
    envoi = askia.envoyer(depense, annulation(depense), utilisateur=gerant)
    assert resultats(envoi) == [APPLIQUEE] * 2
    assert du_mois(askia, "2026-12-01", operateur).status_code == 403


def test_une_imprimerie_ne_touche_pas_les_depenses_d_une_autre(askia, autre):
    depense = nouvelle_depense(askia)
    askia.envoyer(depense)
    intrus = resultats(autre.envoyer(annulation(depense), nouvelle_depense(askia)))
    assert [statut for statut, _ in intrus] == ["refusee"] * 2
    assert depenses(autre) == []


def test_un_mois_reste_sur_l_appareil_le_reste_se_demande(askia):
    ancienne = nouvelle_depense(askia, cree_le=il_y_a(days=40))
    askia.envoyer(ancienne)
    assert depenses(askia) == []
    mois = timezone.localdate(timezone.now() - timedelta(days=40)).isoformat()
    [lue] = du_mois(askia, mois).data
    assert lue["id"] == ancienne["donnees"]["id"]
    assert du_mois(askia, "2020-01-01").data == []
    assert du_mois(askia, "").status_code == 400


def test_allumer_la_caisse_plus_tard_reprend_les_depenses(askia):
    with askia.contexte():
        ModuleActif.objects.get(code="caisse").delete()
    askia.envoyer(nouvelle_depense(askia), nouvelle_depense(askia, 700, categorie="remise"))
    call_command("activer_module", "caisse", organisation=askia.organisation.id)
    with askia.contexte():
        assert sorted(m.montant for m in Mouvement.objects.all()) == [-5_000, -700]


def test_rien_ne_s_efface(askia):
    depense = nouvelle_depense(askia)
    askia.envoyer(depense, annulation(depense))
    with askia.contexte():
        with pytest.raises(Exception, match="ajout seul"), transaction.atomic():
            Depense.objects.update(montant=1)
        with pytest.raises(Exception, match="ajout seul"), transaction.atomic():
            Annulation.objects.all().delete()


def test_la_caisse_connait_toutes_les_origines():
    """Une origine ajoutée ici et oubliée dans la caisse ferait disparaître une sortie."""
    assert set(Origine.values) - {Origine.HORS_CAISSE} == set(Moyen.values)
