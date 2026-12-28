import uuid
from datetime import timedelta

import pytest
from django.db import transaction
from django.utils import timezone

from modules.caisse.models import Mouvement
from modules.catalogue.models import Prestation
from modules.ventes.models import Annulation, Ligne, Vente
from noyau.audit.models import EntreeAudit
from noyau.evenements.models import Evenement
from noyau.numerotation.services import numero_suivant
from noyau.organisations.models import Boutique
from noyau.registre import Role

from .conftest import operation


def nouvelle_prestation(nom="Photocopie A4", prix=25, **champs):
    donnees = {"id": str(uuid.uuid4()), "nom": nom, "prix_unitaire": prix}
    return operation("prestation.creer", {**donnees, "favori": True, "actif": True, **champs})


def modification(creation, version=1, **champs):
    return operation("prestation.modifier", {**creation["donnees"], "version": version, **champs})


def ligne(prestation, quantite=1, prix=None):
    donnees = prestation["donnees"]
    prix = prix or donnees["prix_unitaire"]
    return {"prestation_id": donnees["id"], "quantite": quantite, "prix_unitaire": prix}


def nouvelle_vente(imprimerie, *lignes, cree_le=None, **champs):
    with imprimerie.contexte():
        boutique_id = str(Boutique.objects.get().id)
    donnees = {
        "id": str(uuid.uuid4()),
        "boutique_id": boutique_id,
        "mode_paiement": "especes",
        "reference_externe": "",
        "lignes": list(lignes),
        **champs,
    }
    return operation("vente.creer", donnees, cree_le=(cree_le or timezone.now()).isoformat())


def annulation(vente, motif="Erreur de quantité"):
    return operation("vente.annuler", {"id": vente["donnees"]["id"], "motif": motif})


def resultats(reponse):
    return [(r["statut"], r["motif"]) for r in reponse.data["resultats"]]


def ventes_du_jour(imprimerie, jour=None):
    jour = jour or timezone.localdate()
    return imprimerie.api().get("/api/v1/ventes/", {"jour": jour.isoformat()}).data


APPLIQUEE = ("appliquee", "")


def test_une_vente_de_bout_en_bout(askia):
    copie, reliure = nouvelle_prestation(), nouvelle_prestation("Reliure", 500)
    vente = nouvelle_vente(
        askia,
        ligne(copie, 40),
        ligne(reliure, 2),
        mode_paiement="orange_money",
        reference_externe="OM-1",
    )
    assert resultats(askia.envoyer(copie, reliure, vente)) == [APPLIQUEE] * 3

    [lue] = ventes_du_jour(askia)
    assert lue["total"] == 40 * 25 + 2 * 500
    assert (lue["mode_paiement"], lue["reference_externe"]) == ("orange_money", "OM-1")
    assert (lue["vendeur"], lue["appareil"]) == ("Patron askiatech", "T1")
    assert [(x["designation"], x["quantite"], x["montant"]) for x in lue["lignes"]] == [
        ("Photocopie A4", 40, 1000),
        ("Reliure", 2, 1000),
    ]
    assert lue["annulation"] is None
    with askia.contexte():
        # La caisse et le stock n'auront que l'événement : il doit tout contenir.
        assert Evenement.objects.get(type="vente.validee").donnees == lue
        assert EntreeAudit.objects.get(action="vente.creer").apres == lue


def test_renvoyer_la_meme_vente_ne_l_encaisse_pas_deux_fois(askia):
    copie = nouvelle_prestation()
    vente = nouvelle_vente(askia, ligne(copie))
    askia.envoyer(copie, vente)
    askia.envoyer(vente)
    # Même vente dans une autre opération : refusée.
    statut, motif = resultats(askia.envoyer({**vente, "id": str(uuid.uuid4())}))[0]
    assert (statut, motif) == ("refusee", "Cette vente existe déjà.")
    assert len(ventes_du_jour(askia)) == 1


def test_le_prix_paye_est_garde_a_cote_du_tarif(askia):
    """Vente faite hors ligne à l'ancien prix, reçue après le changement de tarif."""
    copie = nouvelle_prestation(prix=25)
    vente = nouvelle_vente(askia, ligne(copie, 10))
    assert (
        resultats(askia.envoyer(copie, modification(copie, prix_unitaire=30), vente))
        == [APPLIQUEE] * 3
    )
    [lue] = ventes_du_jour(askia)
    assert lue["total"] == 250
    assert (lue["lignes"][0]["prix_unitaire"], lue["lignes"][0]["prix_catalogue"]) == (25, 30)


def test_changer_un_tarif_ne_change_pas_les_ventes_passees(askia):
    copie = nouvelle_prestation()
    askia.envoyer(copie, nouvelle_vente(askia, ligne(copie)))
    avant = ventes_du_jour(askia)
    askia.envoyer(modification(copie, nom="Copie", prix_unitaire=50))
    assert ventes_du_jour(askia) == avant


def test_une_prestation_retiree_entre_temps_n_annule_pas_la_vente(askia):
    copie = nouvelle_prestation()
    retrait = modification(copie, actif=False)
    vente = nouvelle_vente(askia, ligne(copie))
    assert resultats(askia.envoyer(copie, retrait, vente)) == [APPLIQUEE] * 3


@pytest.mark.parametrize(
    ("changement", "motif"),
    [
        ({"lignes": []}, "vide"),
        ({"mode_paiement": "troc"}, "mode_paiement"),
        ({"boutique_id": str(uuid.uuid4())}, "boutique"),
    ],
)
def test_saisies_refusees(askia, changement, motif):
    copie = nouvelle_prestation()
    vente = nouvelle_vente(askia, ligne(copie), **changement)
    statut, recu = resultats(askia.envoyer(copie, vente))[1]
    assert statut == "refusee"
    assert motif in recu
    assert ventes_du_jour(askia) == []


@pytest.mark.parametrize("champs", [{"quantite": 0}, {"quantite": -5}, {"prix_unitaire": 0}])
def test_quantite_et_prix_toujours_positifs(askia, champs):
    copie = nouvelle_prestation()
    vente = nouvelle_vente(askia, {**ligne(copie), **champs})
    assert resultats(askia.envoyer(copie, vente))[1][0] == "refusee"


def test_on_ne_vend_ni_n_annule_rien_d_une_autre_imprimerie(askia, autre):
    copie = nouvelle_prestation()
    vente = nouvelle_vente(askia, ligne(copie))
    askia.envoyer(copie, vente)

    chez_l_autre = nouvelle_vente(autre, ligne(copie))
    boutique_d_askia = nouvelle_vente(askia, ligne(copie))
    reponses = resultats(autre.envoyer(chez_l_autre, boutique_d_askia, annulation(vente)))
    assert [statut for statut, _ in reponses] == ["refusee"] * 3
    assert ventes_du_jour(autre) == []
    assert ventes_du_jour(askia)[0]["annulation"] is None


def test_annuler_garde_la_vente_avec_le_motif(askia):
    copie = nouvelle_prestation()
    vente = nouvelle_vente(askia, ligne(copie))
    askia.envoyer(copie, vente)
    gerant = askia.employe(Role.GERANT)
    assert resultats(askia.envoyer(annulation(vente), utilisateur=gerant)) == [APPLIQUEE]

    [lue] = ventes_du_jour(askia)
    assert lue["total"] == 25
    assert (lue["annulation"]["motif"], lue["annulation"]["par"]) == (
        "Erreur de quantité",
        "Gérant",
    )
    with askia.contexte():
        assert Evenement.objects.get(type="vente.annulee").donnees == lue
        entree = EntreeAudit.objects.get(action="vente.annuler")
        assert entree.avant["annulation"] is None
        assert entree.apres["annulation"]["motif"] == "Erreur de quantité"


def test_annulations_refusees(askia):
    copie = nouvelle_prestation()
    vente = nouvelle_vente(askia, ligne(copie))
    inconnue = nouvelle_vente(askia, ligne(copie))
    reponse = askia.envoyer(
        copie,
        vente,
        annulation(vente, motif="  "),
        annulation(vente),
        annulation(vente),
        annulation(inconnue),
    )
    statuts = [statut for statut, _ in resultats(reponse)]
    assert statuts == ["appliquee", "appliquee", "refusee", "appliquee", "refusee", "refusee"]
    assert "déjà annulée" in resultats(reponse)[4][1]


def test_la_base_refuse_de_modifier_ou_d_effacer_une_vente(askia):
    copie = nouvelle_prestation()
    vente = nouvelle_vente(askia, ligne(copie))
    askia.envoyer(copie, vente, annulation(vente))
    with askia.contexte():
        for action in (
            lambda: Vente.objects.update(total=1),
            lambda: Ligne.objects.update(quantite=1),
            lambda: Annulation.objects.all().delete(),
        ):
            with pytest.raises(Exception, match="ajout seul"), transaction.atomic():
                action()


def test_qui_peut_vendre_et_changer_les_prix(askia):
    copie = nouvelle_prestation()
    askia.envoyer(copie)
    gerant, operateur = askia.employe(Role.GERANT), askia.employe(Role.OPERATEUR)
    refus = ("refusee", "Votre rôle ne permet pas cette action.")

    prix = modification(copie, prix_unitaire=10)
    vente = nouvelle_vente(askia, ligne(copie))
    assert resultats(askia.envoyer(vente, prix, utilisateur=gerant)) == [APPLIQUEE, refus]
    vente = nouvelle_vente(askia, ligne(copie))
    assert resultats(askia.envoyer(vente, utilisateur=operateur)) == [refus]
    api = askia.api(operateur)
    assert api.get("/api/v1/ventes/", {"jour": "2026-12-23"}).status_code == 403
    assert "ventes" not in api.get("/api/v1/synchronisation/references").data["jeux"]
    assert [p["nom"] for p in api.get("/api/v1/catalogue/").data] == ["Photocopie A4"]


def test_le_vendeur_annule_seulement_ses_propres_ventes(askia):
    copie = nouvelle_prestation()
    awa, issa = askia.employe(Role.VENDEUR), askia.employe(Role.VENDEUR)
    vente = nouvelle_vente(askia, ligne(copie))
    askia.envoyer(copie)
    askia.envoyer(vente, utilisateur=awa)

    [(statut, motif)] = resultats(askia.envoyer(annulation(vente), utilisateur=issa))
    assert statut == "refusee" and "tes propres ventes" in motif
    [(statut, _)] = resultats(askia.envoyer(annulation(vente, motif=" "), utilisateur=awa))
    assert statut == "refusee"
    assert resultats(askia.envoyer(annulation(vente), utilisateur=awa)) == [APPLIQUEE]

    [lue] = ventes_du_jour(askia)
    assert lue["annulation"]["motif"] == "Erreur de quantité"
    with askia.contexte():
        entree = EntreeAudit.objects.get(action="vente.annuler")
        assert entree.acteur_id == awa.id
    jeux = askia.api(awa).get("/api/v1/synchronisation/references").data["jeux"]
    assert sorted(jeux) == ["caisses", "prestations", "ventes"]


def test_conflit_sur_un_tarif(askia):
    copie = nouvelle_prestation()
    reponse = askia.envoyer(
        copie, modification(copie, prix_unitaire=30), modification(copie, prix_unitaire=35)
    )
    assert "modifié entre-temps" in resultats(reponse)[2][1]
    with askia.contexte():
        assert Prestation.objects.get().prix_unitaire == 30


def test_l_appareil_garde_les_ventes_de_la_semaine(askia):
    copie = nouvelle_prestation()
    ancienne = nouvelle_vente(askia, ligne(copie), cree_le=timezone.now() - timedelta(days=10))
    recente = nouvelle_vente(askia, ligne(copie))
    askia.envoyer(copie, ancienne, recente)
    [lue] = askia.api().get("/api/v1/synchronisation/references").data["jeux"]["ventes"]
    assert lue["id"] == recente["donnees"]["id"]
    assert lue["expire_le"] > timezone.now().isoformat()
    # L'ancienne reste consultable en ligne.
    jour = timezone.localdate() - timedelta(days=10)
    assert [v["id"] for v in ventes_du_jour(askia, jour)] == [ancienne["donnees"]["id"]]


def test_une_annulation_revient_sur_les_autres_appareils(askia):
    copie = nouvelle_prestation()
    vente = nouvelle_vente(askia, ligne(copie))
    askia.envoyer(copie, vente)
    # Le curseur recule de 60 secondes : on se place après l'arrivée de la vente.
    depuis = timezone.now()

    def jeu():
        reponse = askia.api().get("/api/v1/synchronisation/references", {"depuis": depuis})
        return reponse.data["jeux"]["ventes"]

    assert jeu() == []
    askia.envoyer(annulation(vente))
    assert [v["annulation"]["motif"] for v in jeu()] == ["Erreur de quantité"]


def test_le_jour_est_obligatoire(askia):
    assert askia.api().get("/api/v1/ventes/").status_code == 400


def test_le_minimum_est_garde_dans_la_vente_et_ne_la_refuse_pas(askia):
    copie = nouvelle_prestation(prix=25, prix_minimum=20)
    vente = nouvelle_vente(askia, ligne(copie, 10, prix=15))
    gerant = askia.employe(Role.GERANT)
    askia.envoyer(copie)
    assert resultats(askia.envoyer(vente, utilisateur=gerant)) == [APPLIQUEE]
    lue = ventes_du_jour(askia)[0]["lignes"][0]
    assert (lue["prix_unitaire"], lue["prix_catalogue"], lue["prix_minimum"]) == (15, 25, 20)


def test_seul_le_proprietaire_vend_sous_le_minimum(askia):
    def permissions(utilisateur):
        return askia.api(utilisateur).get("/api/v1/moi").data["permissions"]

    assert "ventes.sous_minimum" in permissions(askia.proprietaire)
    assert "ventes.sous_minimum" not in permissions(askia.employe(Role.GERANT))


def test_le_minimum_est_facultatif_et_sous_le_prix_de_depart(askia):
    copie = nouvelle_prestation(prix=25, prix_minimum=30)
    assert "dépasse" in resultats(askia.envoyer(copie))[0][1]

    copie = nouvelle_prestation(prix=25, prix_minimum=20)
    ancienne_saisie = modification(copie, nom="Copie")
    del ancienne_saisie["donnees"]["prix_minimum"]
    askia.envoyer(copie, ancienne_saisie)
    with askia.contexte():
        assert Prestation.objects.get().prix_minimum == 20
    askia.envoyer(modification(copie, version=2, prix_minimum=None))
    with askia.contexte():
        assert Prestation.objects.get().prix_minimum is None


def test_les_recus_se_suivent_meme_apres_un_refus(askia, autre):
    copie = nouvelle_prestation()
    refusee = nouvelle_vente(askia, ligne(copie), boutique_id=str(uuid.uuid4()))
    # Le stock ou la caisse peut refuser après l'attribution du numéro : on le rejoue ici.
    askia.envoyer(copie, nouvelle_vente(askia, ligne(copie), numero_appareil=1), refusee)
    with askia.contexte(), pytest.raises(RuntimeError), transaction.atomic():
        assert numero_suivant("recu") == 2
        raise RuntimeError
    premiere = nouvelle_vente(askia, ligne(copie), numero_appareil=2)
    askia.envoyer(premiere, annulation(premiere), nouvelle_vente(askia, ligne(copie)))
    lues = sorted(ventes_du_jour(askia), key=lambda v: v["numero"])
    assert [(v["numero"], v["numero_provisoire"]) for v in lues] == [
        (1, "T1-000001"),
        (2, "T1-000002"),
        (3, None),  # appareil pas encore mis à jour
    ]
    assert lues[1]["annulation"]

    # Chaque imprimerie a sa propre suite.
    affiche = nouvelle_prestation("Affiche")
    autre.envoyer(affiche, nouvelle_vente(autre, ligne(affiche)))
    assert [v["numero"] for v in ventes_du_jour(autre)] == [1]


def test_la_tva_s_ajoute_seulement_si_on_la_demande(askia):
    copie = nouvelle_prestation(prix=25)
    sans = nouvelle_vente(askia, ligne(copie, 40))
    avec = nouvelle_vente(askia, ligne(copie, 40), ligne(copie, 1), taux_tva=18)
    inconnue = nouvelle_vente(askia, ligne(copie), taux_tva=12)
    reponse = askia.envoyer(copie, sans, avec, inconnue)
    assert [statut for statut, _ in resultats(reponse)] == ["appliquee"] * 3 + ["refusee"]
    lues = {v["id"]: v for v in ventes_du_jour(askia)}
    lue = lues[sans["donnees"]["id"]]
    assert (lue["total"], lue["montant_tva"], lue["lignes"][0]["taux_tva"]) == (1000, 0, 0)
    lue = lues[avec["donnees"]["id"]]
    # 1 025 x 18 % = 184,5 : arrondi au franc supérieur.
    assert (lue["total"], lue["montant_tva"]) == (1210, 185)
    assert [(x["montant"], x["taux_tva"]) for x in lue["lignes"]] == [(1000, 18), (25, 18)]
    with askia.contexte():
        # La caisse encaisse ce que le client a vraiment payé.
        assert set(Mouvement.objects.values_list("montant", flat=True)) == {1000, 1210}
