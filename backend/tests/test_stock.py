import uuid
from datetime import timedelta

import pytest
from django.core.management import call_command
from django.db import transaction
from django.utils import timezone

from modules.stock.models import Annulation, Mouvement, Saisie
from noyau.evenements.models import Evenement
from noyau.organisations.models import Boutique, ModuleActif
from noyau.registre import Role

from .conftest import operation
from .test_caisse import caisses, il_y_a, lignes, ouverture
from .test_depenses import annulation as annulation_depense
from .test_depenses import depenses, nouvelle_depense
from .test_ventes import annulation as annulation_vente
from .test_ventes import ligne, nouvelle_prestation, nouvelle_vente, resultats

APPLIQUEE = ("appliquee", "")
RAME = 500


def boutique(imprimerie):
    with imprimerie.contexte():
        return str(Boutique.objects.get().id)


def nouvel_article(nom="A4 80 g", **champs):
    donnees = {"id": str(uuid.uuid4()), "nom": nom, "feuilles_par_rame": RAME, "seuil": None}
    return operation("article.creer", {**donnees, "actif": True, **champs})


def reglage(prestation, *papiers, version=0):
    """`papiers` : des (article, feuilles, pour)."""
    lignes_ = [{"article_id": a["donnees"]["id"], "feuilles": f, "pour": p} for a, f, p in papiers]
    donnees = {"id": prestation["donnees"]["id"], "version": version, "lignes": lignes_}
    return operation("composition.definir", donnees)


def saisie(type_, imprimerie, article, quantite, cree_le=None, **champs):
    donnees = {
        "id": str(uuid.uuid4()),
        "boutique_id": boutique(imprimerie),
        "article_id": article["donnees"]["id"],
        "quantite": quantite,
        **champs,
    }
    return operation(type_, donnees, cree_le=cree_le or il_y_a(hours=2))


def achat(imprimerie, article, quantite=10 * RAME, montant=25_000, origine="especes", **champs):
    depense = origine and {
        "id": str(uuid.uuid4()),
        "categorie": "papier",
        "origine": origine,
        "description": "A4 80 g, 10 rames",
    }
    return saisie(
        "achat.creer",
        imprimerie,
        article,
        quantite,
        **{"montant": montant, "fournisseur": "", "depense": depense, **champs},
    )


def comptage(imprimerie, article, quantite, cree_le=None, motif=""):
    return saisie("stock.compter", imprimerie, article, quantite, cree_le, motif=motif)


def sortie(imprimerie, article, quantite, cree_le=None, nature="perte"):
    return saisie(
        "stock.sortir", imprimerie, article, quantite, cree_le, nature=nature, motif="Bourrage"
    )


def annulation(saisie_, motif="Erreur de saisie"):
    return operation("stock.annuler", {"id": saisie_["donnees"]["id"], "motif": motif})


def jeu(imprimerie, code, depuis=None):
    parametres = {"depuis": depuis} if depuis else {}
    reponse = imprimerie.api().get("/api/v1/synchronisation/references", parametres)
    return {fiche["id"]: fiche for fiche in reponse.data["jeux"][code]}


def niveau(imprimerie, article):
    niveaux = jeu(imprimerie, "stock_articles")[article["donnees"]["id"]]["niveaux"]
    return niveaux[0]["feuilles"] if niveaux else 0


def ecart(imprimerie, comptage_, depuis=None):
    lue = jeu(imprimerie, "stock_saisies", depuis)[comptage_["donnees"]["id"]]
    return None if lue["premier"] else lue["quantite"] - lue["attendu"]


def annonces(imprimerie, type_):
    with imprimerie.contexte():
        evenements = Evenement.objects.filter(type=type_).order_by("publie_le")
        return [evenement.donnees for evenement in evenements]


@pytest.fixture
def copie(askia):
    """Une photocopie qui consomme une feuille d'A4."""
    article, prestation = nouvel_article(), nouvelle_prestation()
    envoi = askia.envoyer(article, prestation, reglage(prestation, (article, 1, 1)))
    assert resultats(envoi) == [APPLIQUEE] * 3
    return article, prestation


def test_une_vente_sort_le_papier_et_son_annulation_le_remet(askia, copie):
    article, prestation = copie
    vente = nouvelle_vente(askia, ligne(prestation, 40))
    askia.envoyer(comptage(askia, article, 1_000), vente)
    assert niveau(askia, article) == 960
    askia.envoyer(annulation_vente(vente))
    assert niveau(askia, article) == 1_000
    assert [a["quantite"] for a in annonces(askia, "stock.mouvement")] == [-40, 40]


def test_recto_verso_et_plusieurs_papiers(askia):
    a4, carton = nouvel_article(), nouvel_article("Carton 250 g")
    recto_verso, livret = nouvelle_prestation("Recto verso"), nouvelle_prestation("Livret")
    reliure = nouvelle_prestation("Reliure")
    askia.envoyer(
        a4,
        carton,
        recto_verso,
        livret,
        reliure,
        reglage(recto_verso, (a4, 1, 2)),
        reglage(livret, (a4, 12, 1), (carton, 1, 1)),
        reglage(reliure),
    )
    # 5 pages en recto verso prennent 3 feuilles. La reliure n'en prend aucune.
    vente = nouvelle_vente(askia, ligne(recto_verso, 5), ligne(livret, 2), ligne(reliure, 3))
    assert resultats(askia.envoyer(vente)) == [APPLIQUEE]
    assert (niveau(askia, a4), niveau(askia, carton)) == (-27, -2)


def test_une_prestation_sans_reglage_se_vend_quand_meme(askia):
    prestation = nouvelle_prestation()
    vente = nouvelle_vente(askia, ligne(prestation, 10))
    assert resultats(askia.envoyer(prestation, vente)) == [APPLIQUEE] * 2
    assert annonces(askia, "stock.mouvement") == []


def test_un_achat_n_est_compte_qu_une_fois(askia, copie):
    """Une seule saisie : le papier entre, une dépense naît, la caisse baisse une fois."""
    article, _ = copie
    achete = achat(askia, article)
    askia.envoyer(ouverture(askia, 50_000, cree_le=il_y_a(hours=8)), achete)
    assert niveau(askia, article) == 5_000
    [depense] = depenses(askia)
    assert (depense["montant"], depense["categorie"]) == (25_000, "papier")
    assert (depense["source_type"], depense["source_id"]) == ("achat", achete["donnees"]["id"])
    assert lignes(caisses(askia)[0], "attendu")["especes"] == 25_000

    # Renvoyé par un téléphone qui n'a pas eu la réponse, puis sous un autre identifiant.
    askia.envoyer(achete)
    [(statut, _)] = resultats(askia.envoyer({**achete, "id": str(uuid.uuid4())}))
    assert statut == "refusee"
    assert (niveau(askia, article), len(depenses(askia))) == (5_000, 1)
    [annonce] = annonces(askia, "achat.recu")
    assert (annonce["quantite"], annonce["montant"], annonce["origine"]) == (5000, 25000, "especes")


def test_un_achat_deja_note_ne_cree_pas_de_depense(askia, copie):
    article, _ = copie
    askia.envoyer(
        ouverture(askia, 50_000, cree_le=il_y_a(hours=8)),
        nouvelle_depense(askia, 25_000, categorie="papier"),
        achat(askia, article, origine=None),
    )
    assert niveau(askia, article) == 5_000
    assert len(depenses(askia)) == 1
    assert lignes(caisses(askia)[0], "attendu")["especes"] == 25_000


def test_annuler_un_achat_annule_sa_depense(askia, copie):
    article, _ = copie
    achete = achat(askia, article)
    askia.envoyer(ouverture(askia, 50_000, cree_le=il_y_a(hours=8)), achete)
    depense = {"donnees": {"id": depenses(askia)[0]["id"]}}

    # Annuler la dépense seule laisserait dans le stock un papier que personne n'a payé.
    [(statut, motif)] = resultats(askia.envoyer(annulation_depense(depense)))
    assert statut == "refusee"
    assert "annule l'achat" in motif

    assert resultats(askia.envoyer(annulation(achete))) == [APPLIQUEE]
    assert niveau(askia, article) == 0
    assert depenses(askia)[0]["annulation"]["motif"] == "Erreur de saisie"
    assert lignes(caisses(askia)[0], "attendu")["especes"] == 50_000
    assert len(annonces(askia, "achat.annule")) == 1
    [(_, motif)] = resultats(askia.envoyer(annulation(achete)))
    assert motif == "Cette saisie est déjà annulée."


def test_un_comptage_montre_ce_qui_manque(askia, copie):
    article, prestation = copie
    premier = comptage(askia, article, 1_000, il_y_a(hours=9))
    vente = nouvelle_vente(askia, ligne(prestation, 100), cree_le=timezone.now())
    vente["cree_le"] = il_y_a(hours=6)
    second = comptage(askia, article, 850, il_y_a(hours=3))
    askia.envoyer(premier, vente, sortie(askia, article, 20, il_y_a(hours=5)), second)
    assert ecart(askia, premier) is None
    assert ecart(askia, second) == -30
    assert niveau(askia, article) == 850


def test_une_vente_recue_apres_le_comptage_corrige_l_ecart(askia, copie):
    """Le papier était déjà parti quand on a compté : le niveau ne baisse pas deux fois."""
    article, prestation = copie
    second = comptage(askia, article, 900, il_y_a(hours=3))
    askia.envoyer(comptage(askia, article, 1_000, il_y_a(hours=9)), second)
    assert ecart(askia, second) == -100

    vente = nouvelle_vente(askia, ligne(prestation, 100))
    vente["cree_le"] = il_y_a(hours=5)
    depuis = timezone.now().isoformat()
    askia.envoyer(vente)
    assert niveau(askia, article) == 900
    # Le comptage repart vers les appareils, avec son écart corrigé.
    assert ecart(askia, second, depuis) == 0


def test_annuler_un_comptage_rend_l_ancien_niveau(askia, copie):
    article, _ = copie
    faux = comptage(askia, article, 10, il_y_a(hours=3))
    askia.envoyer(comptage(askia, article, 1_000, il_y_a(hours=9)), faux)
    depuis = timezone.now().isoformat()
    askia.envoyer(annulation(faux))
    assert niveau(askia, article) == 1_000
    assert article["donnees"]["id"] in jeu(askia, "stock_articles", depuis)


def test_annuler_une_erreur_faite_avant_un_comptage_ne_touche_pas_le_niveau(askia, copie):
    article, _ = copie
    erreur = sortie(askia, article, 300, il_y_a(hours=5))
    compte = comptage(askia, article, 1_000, il_y_a(hours=3))
    askia.envoyer(comptage(askia, article, 1_000, il_y_a(hours=9)), erreur, compte)
    assert ecart(askia, compte) == 300
    askia.envoyer(annulation(erreur))
    assert (niveau(askia, article), ecart(askia, compte)) == (1_000, 0)


def test_le_seuil_est_annonce_une_seule_fois(askia):
    article = nouvel_article(seuil=500)
    askia.envoyer(
        article,
        comptage(askia, article, 600, il_y_a(hours=9)),
        sortie(askia, article, 50),
        sortie(askia, article, 50),
        sortie(askia, article, 50),
    )
    [annonce] = annonces(askia, "stock.seuil_atteint")
    assert (annonce["niveau"], annonce["seuil"]) == (500, 500)


def test_changer_un_reglage_ne_change_pas_les_ventes_passees(askia, copie):
    article, prestation = copie
    vente = nouvelle_vente(askia, ligne(prestation, 10))
    askia.envoyer(vente, reglage(prestation, (article, 3, 1), version=1))
    assert niveau(askia, article) == -10
    askia.envoyer(annulation_vente(vente))
    assert niveau(askia, article) == 0
    [(statut, motif)] = resultats(askia.envoyer(reglage(prestation, version=1)))
    assert (statut, "modifié entre-temps" in motif) == ("refusee", True)


def test_modifier_un_papier(askia, copie):
    article, _ = copie
    nouveau = {**article["donnees"], "nom": "A4 75 g", "seuil": 1_000, "version": 1}
    assert resultats(askia.envoyer(operation("article.modifier", nouveau))) == [APPLIQUEE]
    lu = jeu(askia, "stock_articles")[article["donnees"]["id"]]
    assert (lu["nom"], lu["seuil"], lu["version"]) == ("A4 75 g", 1_000, 2)
    [(statut, _)] = resultats(askia.envoyer(operation("article.modifier", nouveau)))
    assert statut == "refusee"


@pytest.mark.parametrize(
    ("champs", "motif"),
    [
        ({"quantite": 0}, "quantite"),
        ({"montant": 0}, "montant"),
        ({"boutique_id": str(uuid.uuid4())}, "boutique n'existe pas"),
        ({"article_id": str(uuid.uuid4())}, "article n'existe pas"),
    ],
)
def test_achats_refuses(askia, copie, champs, motif):
    demande = achat(askia, copie[0])
    demande["donnees"] |= champs
    [(statut, recu)] = resultats(askia.envoyer(demande))
    assert statut == "refusee"
    assert motif in recu
    # Rien à moitié : pas de dépense sans papier.
    assert depenses(askia) == []


def test_qui_peut_quoi(askia, copie):
    article, prestation = copie
    gerant, operateur = askia.employe(Role.GERANT), askia.employe(Role.OPERATEUR)
    refus = ("refusee", "Votre rôle ne permet pas cette action.")
    envoi = askia.envoyer(
        nouvel_article(),
        reglage(prestation, version=1),
        achat(askia, article),
        comptage(askia, article, 10),
        utilisateur=gerant,
    )
    assert resultats(envoi) == [refus, refus, APPLIQUEE, APPLIQUEE]
    envoi = askia.envoyer(sortie(askia, article, 1), utilisateur=operateur)
    assert resultats(envoi) == [refus]
    assert askia.api(operateur).get("/api/v1/stock/articles").status_code == 403


def test_une_imprimerie_ne_touche_pas_le_stock_d_une_autre(askia, autre, copie):
    article, prestation = copie
    achete = achat(askia, article)
    askia.envoyer(achete)
    intrus = autre.envoyer(
        annulation(achete),
        comptage(autre, article, 5),
        reglage(prestation, version=1),
    )
    assert [statut for statut, _ in resultats(intrus)] == ["refusee"] * 3
    assert jeu(autre, "stock_articles") == jeu(autre, "stock_saisies") == {}


def test_un_mois_reste_sur_l_appareil_le_reste_se_demande(askia, copie):
    article, _ = copie
    ancien = comptage(askia, article, 700, il_y_a(days=40))
    askia.envoyer(ancien)
    assert jeu(askia, "stock_saisies") == {}
    assert niveau(askia, article) == 700
    demande = {
        "article": article["donnees"]["id"],
        "avant": (timezone.now() - timedelta(days=31)).isoformat(),
    }
    [lue] = askia.api().get("/api/v1/stock/saisies", demande).data
    assert lue["id"] == ancien["donnees"]["id"]
    assert askia.api().get("/api/v1/stock/saisies").status_code == 400


def test_allumer_le_stock_plus_tard(askia):
    """Les ventes passées ne sortent rien : aucun papier n'était encore réglé."""
    with askia.contexte():
        ModuleActif.objects.get(code="stock").delete()
    prestation, article = nouvelle_prestation(), nouvel_article()
    askia.envoyer(prestation, nouvelle_vente(askia, ligne(prestation, 10)))
    call_command("activer_module", "stock", organisation=askia.organisation.id)
    envoi = askia.envoyer(article, reglage(prestation, (article, 1, 1)))
    assert resultats(envoi) == [APPLIQUEE] * 2
    assert niveau(askia, article) == 0


def test_rien_ne_s_efface(askia, copie):
    achete = achat(askia, copie[0])
    askia.envoyer(achete, annulation(achete))
    with askia.contexte():
        for modele in (Saisie, Annulation, Mouvement):
            with pytest.raises(Exception, match="ajout seul"), transaction.atomic():
                modele.objects.update(cree_le=timezone.now())


def test_une_reliure_consomme_des_plastiques_et_un_anneau(askia):
    """Et la colle, qu'aucune prestation ne cite, se suit par achats et comptages."""
    en_boite = {"famille": "reliure", "unite": "piece", "conditionnement": "boite"}
    plastique = nouvel_article("Plastique A4", feuilles_par_rame=100, **en_boite)
    anneau = nouvel_article("Anneau 10 mm", feuilles_par_rame=50, **en_boite)
    colle = nouvel_article(
        "Colle", famille="fourniture", unite="tube", conditionnement="unite", feuilles_par_rame=1
    )
    reliure = nouvelle_prestation("Reliure", 500)
    envoi = askia.envoyer(
        plastique,
        anneau,
        colle,
        reliure,
        reglage(reliure, (plastique, 2, 1), (anneau, 1, 1)),
        achat(askia, colle, 6, 3_000),
        nouvelle_vente(askia, ligne(reliure, 3)),
        comptage(askia, colle, 4, il_y_a(hours=1)),
    )
    assert resultats(envoi) == [APPLIQUEE] * 8
    assert [niveau(askia, a) for a in (plastique, anneau, colle)] == [-6, -3, 4]
    [achete] = [s for s in jeu(askia, "stock_saisies").values() if s["nature"] == "achat"]
    assert (achete["designation"], achete["unite"]) == ("Colle", "tube")


def test_du_toner_est_une_depense_de_toner(askia):
    toner = nouvel_article("Toner noir", famille="encre", unite="cartouche", feuilles_par_rame=1)
    achete = achat(askia, toner, 1, 15_000)
    achete["donnees"]["depense"]["categorie"] = "toner"
    interdit = achat(askia, toner, 1, 15_000)
    interdit["donnees"]["depense"]["categorie"] = "remise"
    [_, bon, refus] = resultats(askia.envoyer(toner, achete, interdit))
    assert (bon, refus[0]) == (APPLIQUEE, "refusee")
    assert [d["categorie"] for d in depenses(askia)] == ["toner"]


def test_un_appareil_pas_a_jour_ne_change_pas_l_unite(askia):
    """Il ne connaît que le papier : ce qu'il n'envoie pas reste tel quel."""
    ancien = nouvel_article()
    assert resultats(askia.envoyer(ancien)) == [APPLIQUEE]
    lu = jeu(askia, "stock_articles")[ancien["donnees"]["id"]]
    assert (lu["famille"], lu["unite"], lu["conditionnement"]) == ("papier", "feuille", "rame")

    anneau = nouvel_article("Anneau", famille="reliure", unite="piece", conditionnement="boite")
    sans_unite = {
        cle: valeur
        for cle, valeur in anneau["donnees"].items()
        if cle not in ("famille", "unite", "conditionnement")
    }
    modification = operation("article.modifier", {**sans_unite, "nom": "Anneau 8 mm", "version": 1})
    assert resultats(askia.envoyer(anneau, modification)) == [APPLIQUEE] * 2
    lu = jeu(askia, "stock_articles")[anneau["donnees"]["id"]]
    assert (lu["nom"], lu["unite"], lu["conditionnement"]) == ("Anneau 8 mm", "piece", "boite")
