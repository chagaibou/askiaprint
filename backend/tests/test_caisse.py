import uuid
from datetime import timedelta

import pytest
from django.core.management import call_command
from django.db import transaction
from django.utils import timezone

from modules.caisse.models import Comptage, Mouvement, Moyen, Session
from modules.ventes.models import ModePaiement
from noyau.audit.models import EntreeAudit
from noyau.evenements.models import Evenement
from noyau.organisations.models import Boutique, ModuleActif
from noyau.registre import Role

from .conftest import operation
from .test_ventes import annulation, ligne, nouvelle_prestation, nouvelle_vente, resultats

APPLIQUEE = ("appliquee", "")


def il_y_a(**duree):
    return (timezone.now() - timedelta(**duree)).isoformat()


def ouverture(imprimerie, fond=10_000, **champs):
    with imprimerie.contexte():
        boutique_id = str(Boutique.objects.get().id)
    donnees = {"id": str(uuid.uuid4()), "boutique_id": boutique_id, "fond": fond}
    return operation("caisse.ouvrir", donnees, **champs)


def cloture(caisse, especes, explication="", orange=0, **champs):
    comptes = [
        {"moyen": "especes", "montant": especes},
        {"moyen": "orange_money", "montant": orange},
    ]
    donnees = {"id": caisse["donnees"]["id"], "comptes": comptes, "explication": explication}
    return operation("caisse.cloturer", donnees, **champs)


def caisses(imprimerie, depuis=None):
    parametres = {"depuis": depuis} if depuis else {}
    reponse = imprimerie.api().get("/api/v1/synchronisation/references", parametres)
    return reponse.data["jeux"]["caisses"]


def lignes(caisse, champ):
    return {x["moyen"]: x[champ] for x in caisse["lignes"]}


@pytest.fixture
def copie(askia):
    prestation = nouvelle_prestation(prix=100)
    askia.envoyer(prestation)
    return prestation


def vente(imprimerie, copie, quantite, heures, **champs):
    quand = timezone.now() - timedelta(hours=heures)
    return nouvelle_vente(imprimerie, ligne(copie, quantite), cree_le=quand, **champs)


def test_une_journee_de_bout_en_bout(askia, copie):
    caisse = ouverture(askia, cree_le=il_y_a(hours=8))
    envoi = askia.envoyer(
        caisse,
        vente(askia, copie, 50, 6),
        vente(askia, copie, 20, 5, mode_paiement="orange_money"),
        cloture(caisse, 14_500, "Monnaie mal rendue", orange=2_000, cree_le=il_y_a(hours=1)),
    )
    assert resultats(envoi) == [APPLIQUEE] * 4

    [lue] = caisses(askia)
    assert lignes(lue, "attendu") == {"especes": 15_000, "orange_money": 2_000, "moov_money": 0}
    assert lignes(lue, "ecart") == {"especes": -500, "orange_money": 0, "moov_money": 0}
    assert lue["ouverture"]["par"] == lue["cloture"]["par"] == "Patron askiatech"
    assert [x["motif"] for x in lue["explications"]] == ["Monnaie mal rendue"]
    assert lue["arrives_apres_cloture"] == lue["caisse_fermee"] == {"nombre": 0, "montant": 0}
    with askia.contexte():
        annonce = Evenement.objects.get(type="caisse.cloturee").donnees
        assert annonce == {cle: valeur for cle, valeur in lue.items() if cle != "expire_le"}
        assert EntreeAudit.objects.get(action="caisse.cloturer").apres == annonce


def test_une_vente_recue_apres_la_cloture_corrige_l_ecart(askia, copie):
    """Un téléphone resté hors ligne envoie sa vente le soir, une fois la caisse comptée."""
    caisse = ouverture(askia, cree_le=il_y_a(hours=8))
    askia.envoyer(caisse, cloture(caisse, 11_000, cree_le=il_y_a(hours=1)))
    assert lignes(caisses(askia)[0], "ecart")["especes"] == 1_000

    depuis = timezone.now().isoformat()
    assert caisses(askia, depuis) == []
    assert resultats(askia.envoyer(vente(askia, copie, 10, 4))) == [APPLIQUEE]
    # La caisse corrigée repart vers les appareils.
    [lue] = caisses(askia, depuis)
    assert lignes(lue, "ecart")["especes"] == 0
    assert lue["arrives_apres_cloture"] == {"nombre": 1, "montant": 1_000}


def test_une_vente_recue_avant_l_ouverture_trouve_sa_caisse(askia, copie):
    askia.envoyer(vente(askia, copie, 10, 4))
    askia.envoyer(ouverture(askia, cree_le=il_y_a(hours=8)))
    [lue] = caisses(askia)
    assert lignes(lue, "attendu")["especes"] == 11_000


def test_annuler_une_vente_sort_l_argent_de_la_caisse_du_moment(askia, copie):
    hier = ouverture(askia, cree_le=il_y_a(hours=30))
    vendue = vente(askia, copie, 10, 28)
    askia.envoyer(hier, vendue, cloture(hier, 11_000, cree_le=il_y_a(hours=20)))
    aujourd_hui = ouverture(askia, 5_000, cree_le=il_y_a(hours=8))
    askia.envoyer(aujourd_hui, annulation(vendue))

    du_jour, de_la_veille = caisses(askia)
    assert lignes(de_la_veille, "ecart")["especes"] == 0
    assert lignes(du_jour, "attendu")["especes"] == 4_000


def test_les_ventes_faites_caisse_fermee_se_voient(askia, copie):
    premiere = ouverture(askia, cree_le=il_y_a(hours=30))
    askia.envoyer(premiere, cloture(premiere, 10_000, cree_le=il_y_a(hours=20)))
    askia.envoyer(vente(askia, copie, 3, 15))
    assert caisses(askia)[0]["caisse_fermee"] == {"nombre": 1, "montant": 300}

    # Une ouverture faite hors ligne et reçue en retard reprend cette vente.
    depuis = timezone.now().isoformat()
    askia.envoyer(ouverture(askia, 0, cree_le=il_y_a(hours=16)))
    ouverte, fermee = caisses(askia, depuis)
    assert fermee["caisse_fermee"] == {"nombre": 0, "montant": 0}
    assert lignes(ouverte, "attendu")["especes"] == 300


def test_une_seule_caisse_ouverte_a_la_fois(askia):
    caisse = ouverture(askia, cree_le=il_y_a(hours=8))
    askia.envoyer(caisse)
    [(statut, motif)] = resultats(askia.envoyer(ouverture(askia)))
    assert statut == "refusee"
    assert "déjà été ouverte par Patron askiatech" in motif

    askia.envoyer(cloture(caisse, 10_000, cree_le=il_y_a(hours=1)))
    [(statut, motif)] = resultats(askia.envoyer(ouverture(askia, cree_le=il_y_a(hours=3))))
    assert (statut, "Vérifie l'heure" in motif) == ("refusee", True)
    assert resultats(askia.envoyer(ouverture(askia, cree_le=il_y_a(minutes=5)))) == [APPLIQUEE]


def test_clotures_refusees(askia):
    caisse = ouverture(askia, cree_le=il_y_a(hours=8))
    askia.envoyer(caisse)
    trop_tot = cloture(caisse, 0, cree_le=il_y_a(hours=9))
    sans_especes = cloture(caisse, 0)
    del sans_especes["donnees"]["comptes"][0]
    double = cloture(caisse, 0)
    double["donnees"]["comptes"] *= 2
    inconnue = cloture(ouverture(askia), 0)
    bonne, encore = cloture(caisse, 10_000), cloture(caisse, 10_000)
    recus = resultats(askia.envoyer(trop_tot, sans_especes, double, inconnue, bonne, encore))
    assert [statut for statut, _ in recus] == ["refusee"] * 4 + ["appliquee", "refusee"]
    assert "avant l'heure d'ouverture" in recus[0][1]
    assert "compter les espèces" in recus[1][1]
    assert "deux fois" in recus[2][1]
    assert "n'existe pas" in recus[3][1]
    assert "déjà clôturée" in recus[5][1]


def test_expliquer_un_ecart_plus_tard(askia):
    caisse = ouverture(askia, cree_le=il_y_a(hours=8))
    explication = {"id": caisse["donnees"]["id"], "motif": "Achat de toner"}
    askia.envoyer(caisse)
    [(statut, _)] = resultats(askia.envoyer(operation("caisse.expliquer", explication)))
    assert statut == "refusee"  # Elle n'est pas encore clôturée.
    askia.envoyer(cloture(caisse, 9_000), operation("caisse.expliquer", explication))
    [lue] = caisses(askia)
    assert [x["motif"] for x in lue["explications"]] == ["Achat de toner"]


def test_qui_peut_tenir_la_caisse(askia):
    gerant, operateur = askia.employe(Role.GERANT), askia.employe(Role.OPERATEUR)
    caisse = ouverture(askia)
    refus = ("refusee", "Votre rôle ne permet pas cette action.")
    assert resultats(askia.envoyer(caisse, utilisateur=operateur)) == [refus]
    caisse["id"] = str(uuid.uuid4())
    envoi = askia.envoyer(caisse, cloture(caisse, 0), utilisateur=gerant)
    assert resultats(envoi) == [APPLIQUEE] * 2
    api = askia.api(operateur)
    assert api.get("/api/v1/caisse/", {"avant": il_y_a(hours=0)}).status_code == 403
    assert "caisses" not in api.get("/api/v1/synchronisation/references").data["jeux"]


def test_le_vendeur_cloture_sans_voir_l_argent_attendu(askia, copie):
    vendeur = askia.employe(Role.VENDEUR)
    api = askia.api(vendeur)
    caisse = ouverture(askia, cree_le=il_y_a(hours=8))
    explication = operation("caisse.expliquer", {"id": caisse["donnees"]["id"], "motif": "x"})
    envoi = askia.envoyer(
        caisse,
        nouvelle_vente(askia, ligne(copie)),
        cloture(caisse, 9_000),
        explication,
        utilisateur=vendeur,
    )
    assert [statut for statut, _ in resultats(envoi)] == ["appliquee"] * 3 + ["refusee"]

    [vue] = api.get("/api/v1/synchronisation/references").data["jeux"]["caisses"]
    assert (vue["cloture"]["par"], vue["lignes"], vue["explications"]) == ("Vendeur", [], [])
    assert api.get("/api/v1/caisse/", {"avant": il_y_a(hours=0)}).status_code == 403
    # Les responsables, eux, voient l'écart.
    [lue] = caisses(askia)
    assert next(x for x in lue["lignes"] if x["moyen"] == "especes")["ecart"] < 0


def test_une_imprimerie_ne_touche_pas_la_caisse_d_une_autre(askia, autre):
    caisse = ouverture(askia)
    askia.envoyer(caisse)
    statuts = resultats(autre.envoyer(cloture(caisse, 0), {**caisse, "id": str(uuid.uuid4())}))
    assert [statut for statut, _ in statuts] == ["refusee"] * 2
    assert caisses(autre) == []


def test_allumer_la_caisse_plus_tard_reprend_les_ventes(askia, copie):
    with askia.contexte():
        ModuleActif.objects.get(code="caisse").delete()
    vendue = vente(askia, copie, 10, 6)
    askia.envoyer(vendue, vente(askia, copie, 5, 5), annulation(vendue))
    for _ in range(2):  # La deuxième fois ne compte rien en double.
        call_command("activer_module", "caisse", organisation=askia.organisation.id)
    with askia.contexte():
        mouvements = Mouvement.objects.order_by("cree_le")
        assert [m.montant for m in mouvements] == [1_000, 500, -1_000]
        assert mouvements[0].cree_le.isoformat() == vendue["cree_le"].replace("Z", "+00:00")


def test_rien_ne_s_efface(askia):
    caisse = ouverture(askia)
    askia.envoyer(caisse, cloture(caisse, 0))
    with askia.contexte():
        for lignes_ in (Session.objects.all(), Comptage.objects.all()):
            with pytest.raises(Exception, match="ajout seul"), transaction.atomic():
                lignes_.delete() if lignes_.model is Comptage else lignes_.update(fond=1)


def test_un_mois_de_caisses_reste_sur_l_appareil(askia):
    ancienne = ouverture(askia, cree_le=il_y_a(days=40))
    askia.envoyer(ancienne)
    # Encore ouverte : on la garde pour pouvoir la clôturer.
    assert "expire_le" not in caisses(askia)[0]
    askia.envoyer(cloture(ancienne, 10_000, cree_le=il_y_a(days=39)))
    assert caisses(askia) == []
    [lue] = askia.api().get("/api/v1/caisse/", {"avant": il_y_a(days=31)}).data
    assert lue["id"] == ancienne["donnees"]["id"]
    assert askia.api().get("/api/v1/caisse/").status_code == 400


def test_la_caisse_connait_tous_les_modes_de_paiement():
    """Un mode ajouté aux ventes et oublié ici ferait disparaître de l'argent."""
    assert set(ModePaiement.values) <= set(Moyen.values)
