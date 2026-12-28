from datetime import datetime, timedelta

import pytest
from django.core.management import call_command
from django.utils import timezone

from modules.tableau.periodes import bornes
from noyau.organisations.models import ModuleActif
from noyau.registre import Role

from .test_caisse import cloture, il_y_a, ouverture
from .test_depenses import annulation as annulation_depense
from .test_depenses import nouvelle_depense
from .test_stock import RAME, achat, comptage, nouvel_article, reglage
from .test_ventes import annulation, ligne, nouvelle_prestation, nouvelle_vente, resultats

APPLIQUEE = ("appliquee", "")


def envoyer(imprimerie, *operations, utilisateur=None):
    reponse = imprimerie.envoyer(*operations, utilisateur=utilisateur)
    assert resultats(reponse) == [APPLIQUEE] * len(operations)


def tableau(imprimerie, periode="semaine", utilisateur=None):
    return imprimerie.api(utilisateur).get("/api/v1/tableau/", {"periode": periode})


def a_bamako(*moment):
    return datetime(*moment, tzinfo=timezone.get_default_timezone())


@pytest.mark.parametrize(
    ("periode", "maintenant", "attendu"),
    [
        ("jour", (2026, 12, 24, 10), [(12, 24), (12, 25), (12, 23), (12, 23, 10)]),
        ("semaine", (2026, 12, 24, 10), [(12, 18), (12, 25), (12, 11), (12, 17, 10)]),
        ("mois", (2026, 12, 24, 10), [(12, 1), (12, 25), (11, 1), (11, 24, 10)]),
        # Février est plus court : la comparaison s'arrête à sa fin.
        ("mois", (2026, 3, 31, 10), [(3, 1), (4, 1), (2, 1), (3, 1)]),
        ("mois_dernier", (2026, 12, 24, 10), [(11, 1), (12, 1), (10, 1), (11, 1)]),
    ],
)
def test_une_periode_se_compare_a_la_meme_duree(periode, maintenant, attendu):
    p = bornes(periode, a_bamako(*maintenant))
    assert [p.debut, p.fin, p.avant_debut, p.avant_fin] == [a_bamako(2026, *x) for x in attendu]


def test_les_ventes_de_la_periode(askia):
    copie, reliure = nouvelle_prestation(), nouvelle_prestation("Reliure", 500)
    gerant = askia.employe(Role.GERANT)
    envoyer(askia, copie, reliure)
    hier = timezone.now() - timedelta(days=1)
    envoyer(
        askia,
        nouvelle_vente(askia, ligne(copie, 40), ligne(reliure, 2), cree_le=hier),
        nouvelle_vente(askia, ligne(reliure), mode_paiement="orange_money"),
        # Dix jours : dans la période d'avant.
        nouvelle_vente(askia, ligne(copie, 4), cree_le=timezone.now() - timedelta(days=10)),
    )
    envoyer(askia, nouvelle_vente(askia, ligne(copie, 10)), utilisateur=gerant)

    lu = tableau(askia).data
    ventes = lu["ventes"]
    assert (ventes["total"], ventes["nombre"]) == (2000 + 500 + 250, 3)
    assert lu["avant"] == {"ventes": 100, "depenses": 0}
    assert {x["mode_paiement"]: x["total"] for x in ventes["par_mode"]} == {
        "especes": 2250,
        "orange_money": 500,
    }
    assert [x["total"] for x in ventes["par_jour"]] == [0, 0, 0, 0, 0, 2000, 750]
    assert ventes["par_jour"][-1]["jour"] == timezone.localdate()
    assert [(x["nom"], x["quantite"], x["total"]) for x in ventes["par_prestation"]] == [
        ("Reliure", 3, 1500),
        ("Photocopie A4", 50, 1250),
    ]
    assert [(x["nom"], x["total"], x["nombre"]) for x in ventes["par_vendeur"]] == [
        ("Patron askiatech", 2500, 2),
        ("Gérant", 250, 1),
    ]


def test_les_ventes_a_prix_change_sont_signalees(askia):
    copie, reliure = nouvelle_prestation(prix_minimum=20), nouvelle_prestation("Reliure", 500)
    gerant = askia.employe(Role.GERANT)
    envoyer(askia, copie, reliure, nouvelle_vente(askia, ligne(copie, 10)))
    baisse = nouvelle_vente(askia, ligne(copie, 100, prix=15), ligne(reliure, 1, prix=400))
    hausse = nouvelle_vente(askia, ligne(copie, 10, prix=30))
    oubliee = nouvelle_vente(askia, ligne(copie, 1000, prix=1))
    envoyer(askia, baisse, hausse, oubliee, annulation(oubliee), utilisateur=gerant)

    ventes = tableau(askia, "jour").data["ventes"]
    # Une vente aux deux lignes changées compte une fois ; une vente annulée, pas du tout.
    assert (ventes["prix_changes"], ventes["ecart_tarifs"]) == (2, -1000 - 100 + 50)
    assert ventes["sous_minimum"] == 1
    assert {v["id"] for v in ventes["dernieres_a_prix_change"]} == {
        baisse["donnees"]["id"],
        hausse["donnees"]["id"],
    }
    assert {v["nom"]: (v["prix_changes"], v["ecart_tarifs"]) for v in ventes["par_vendeur"]} == {
        "Gérant": (2, -1050),
        "Patron askiatech": (0, 0),
    }


def test_la_tva_est_comptee_a_part(askia):
    reliure = nouvelle_prestation("Reliure", 500)
    envoyer(
        askia,
        reliure,
        nouvelle_vente(askia, ligne(reliure, 2), taux_tva=18),
        nouvelle_vente(askia, ligne(reliure)),
    )
    ventes = tableau(askia, "jour").data["ventes"]
    assert (ventes["total"], ventes["montant_tva"]) == (1180 + 500, 180)
    assert ventes["par_prestation"][0]["total"] == 1500
    # Le prix de la ligne est hors taxe : la TVA n'est pas un prix changé.
    assert ventes["prix_changes"] == 0


def test_annuler_aujourd_hui_une_vieille_vente_se_voit_aujourd_hui(askia):
    copie = nouvelle_prestation()
    ancienne = nouvelle_vente(askia, ligne(copie, 40), cree_le=timezone.now() - timedelta(days=3))
    maintenant = timezone.now().isoformat()
    envoyer(askia, copie, ancienne, {**annulation(ancienne), "cree_le": maintenant})
    ventes = tableau(askia, "jour").data["ventes"]
    assert (ventes["total"], ventes["nombre"]) == (0, 0)
    assert (ventes["annulations"]["nombre"], ventes["annulations"]["montant"]) == (1, 1000)
    assert ventes["annulations"]["dernieres"][0]["annulation"]["motif"] == "Erreur de quantité"
    assert tableau(askia).data["ventes"]["total"] == 0


def test_l_argent_remis_n_est_pas_une_depense(askia):
    maintenant = il_y_a(seconds=1)
    annulee = nouvelle_depense(askia, 9_000, maintenant)
    envoyer(
        askia,
        nouvelle_depense(askia, 5_000, maintenant),
        nouvelle_depense(askia, 7_000, maintenant, categorie="loyer", origine="hors_caisse"),
        nouvelle_depense(askia, 30_000, maintenant, categorie="remise"),
        annulee,
        annulation_depense(annulee),
    )
    depenses = tableau(askia).data["depenses"]
    assert (depenses["total"], depenses["nombre"], depenses["remis"]) == (12_000, 2, 30_000)
    assert depenses["par_categorie"] == [
        {"categorie": "loyer", "total": 7_000},
        {"categorie": "toner", "total": 5_000},
    ]


def test_seules_les_caisses_en_ecart_sont_montrees(askia):
    juste, fausse = ouverture(askia, cree_le=il_y_a(hours=50)), ouverture(askia)
    fausse["cree_le"] = il_y_a(hours=30)
    envoyer(
        askia,
        juste,
        cloture(juste, 10_000, cree_le=il_y_a(hours=40)),
        fausse,
        cloture(fausse, 9_000, "Monnaie mal rendue", cree_le=il_y_a(hours=25)),
    )
    caisse = tableau(askia).data["caisse"]
    assert caisse["clotures"] == 2
    [en_ecart] = caisse["en_ecart"]
    assert en_ecart["id"] == fausse["donnees"]["id"]
    assert en_ecart["lignes"][0]["ecart"] == -1_000


def test_seuls_les_comptages_en_ecart_d_articles_suivis_sont_montres(askia):
    copie, a4, colle = nouvelle_prestation(), nouvel_article(), nouvel_article("Colle")
    envoyer(askia, copie, a4, colle, reglage(copie, (a4, 1, 1)))
    for article in (a4, colle):
        envoyer(
            askia,
            comptage(askia, article, 100, il_y_a(hours=60)),
            achat(askia, article, RAME, cree_le=il_y_a(hours=50)),
            comptage(askia, article, 590, il_y_a(hours=40)),
        )
    [ecart] = tableau(askia).data["stock"]["comptages_en_ecart"]
    assert (ecart["designation"], ecart["quantite"], ecart["attendu"]) == ("A4 80 g", 590, 600)


def test_reserve_au_proprietaire(askia):
    for role in (Role.GERANT, Role.OPERATEUR):
        assert tableau(askia, utilisateur=askia.employe(role)).status_code == 403


def test_une_imprimerie_ne_voit_pas_les_chiffres_d_une_autre(askia, autre):
    copie = nouvelle_prestation()
    envoyer(askia, copie, nouvelle_vente(askia, ligne(copie)))
    assert tableau(autre).data["ventes"]["total"] == 0


def test_un_module_eteint_n_a_pas_de_partie(askia):
    with askia.contexte():
        ModuleActif.objects.exclude(code__in=["catalogue", "ventes"]).delete()
    call_command("activer_module", "tableau", organisation=askia.organisation.id)
    lu = tableau(askia).data
    assert (lu["depenses"], lu["caisse"], lu["stock"]) == (None, None, None)
    assert lu["avant"] == {"ventes": 0, "depenses": None}


def test_la_periode_est_obligatoire(askia):
    assert tableau(askia, "siecle").status_code == 400
