from django.utils import timezone

from noyau.audit.models import EntreeAudit
from noyau.registre import Role

from .conftest import operation


def modification(version=1, **champs):
    donnees = {"nom": "AskiaTech", "adresse": "Hamdallaye ACI 2000", "telephone": "76 00 00 00"}
    return operation("imprimerie.modifier", {**donnees, "version": version, **champs})


def resultats(reponse):
    return [(r["statut"], r["motif"]) for r in reponse.data["resultats"]]


def fiches(imprimerie, utilisateur=None, **parametres):
    api = imprimerie.api(utilisateur)
    return api.get("/api/v1/synchronisation/references", parametres).data["jeux"]["imprimerie"]


def test_le_proprietaire_change_les_coordonnees_du_recu(askia, autre):
    depuis = timezone.now()
    assert fiches(askia, depuis=depuis) == []
    assert resultats(askia.envoyer(modification())) == [("appliquee", "")]

    # Tous les rôles les reçoivent, et le nom suit partout.
    [fiche] = fiches(askia, askia.employe(Role.OPERATEUR), depuis=depuis)
    assert (fiche["nom"], fiche["adresse"], fiche["telephone"], fiche["version"]) == (
        "AskiaTech",
        "Hamdallaye ACI 2000",
        "76 00 00 00",
        2,
    )
    assert askia.api().get("/api/v1/moi").data["organisation"]["nom"] == "AskiaTech"
    assert fiches(autre)[0]["nom"] == "autre"
    with askia.contexte():
        assert EntreeAudit.objects.get(action="imprimerie.modifier").avant["adresse"] == ""


def test_modifications_refusees(askia):
    gerant = askia.employe(Role.GERANT)
    refus = ("refusee", "Votre rôle ne permet pas cette action.")
    assert resultats(askia.envoyer(modification(), utilisateur=gerant)) == [refus]
    reponse = askia.envoyer(
        modification(nom="  "), modification(adresse="", telephone=""), modification()
    )
    assert [statut for statut, _ in resultats(reponse)] == ["refusee", "appliquee", "refusee"]
    assert "entre-temps" in resultats(reponse)[2][1]
