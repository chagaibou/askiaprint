from noyau.contexte import contexte_actuel
from noyau.evenements.services import publier
from noyau.organisations.services import verrouiller_boutique
from noyau.registre import Resultat
from noyau.synchronisation.services import RefusOperation

from .models import Cloture, Comptage, Explication, Session
from .services import obtenir_caisse


def ouvrir(donnees: dict) -> Resultat:
    """Ouvre la caisse de la boutique. Une seule à la fois, sans chevauchement d'horaires."""
    # Le verrou empêche deux appareils d'ouvrir la même caisse en même temps.
    if not verrouiller_boutique(donnees["boutique_id"]):
        raise RefusOperation("Cette boutique n'existe pas.")
    if Session.objects.filter(id=donnees["id"]).exists():
        raise RefusOperation("Cette caisse existe déjà.")
    sessions = Session.objects.filter(boutique_id=donnees["boutique_id"])
    ouverte = sessions.filter(cloture__isnull=True).select_related("cree_par").first()
    if ouverte is not None:
        raise RefusOperation(
            f"La caisse a déjà été ouverte par {ouverte.cree_par.nom}. "
            "Abandonne cette ouverture et utilise la caisse déjà ouverte."
        )
    if sessions.filter(cloture__cree_le__gt=contexte_actuel().horodatage).exists():
        raise RefusOperation(
            "Une autre caisse a été clôturée après l'heure de cette ouverture. "
            "Vérifie l'heure de l'appareil, puis ouvre la caisse à nouveau."
        )
    session = Session.objects.create(
        id=donnees["id"], boutique_id=donnees["boutique_id"], fond=donnees["fond"]
    )
    apres = obtenir_caisse(session.id)
    publier("caisse.ouverte", apres)
    # Au journal, seulement ce que la personne a saisi.
    return Resultat("caisse", session.id, None, {"id": apres["id"], "fond": session.fond})


def _verrouiller(session_id) -> Session:
    session = Session.objects.select_for_update().filter(id=session_id).first()
    if session is None:
        raise RefusOperation(
            "Cette caisse n'existe pas sur le serveur : son ouverture a été refusée."
        )
    return session


def cloturer(donnees: dict) -> Resultat:
    """Enregistre l'argent compté.

    Un écart sans explication n'est pas refusé : l'appareil ne connaissait peut-être pas
    les ventes d'un autre téléphone. L'écart reste affiché « à expliquer ».
    """
    session = _verrouiller(donnees["id"])
    if Cloture.objects.filter(session=session).exists():
        raise RefusOperation("Cette caisse est déjà clôturée.")
    if contexte_actuel().horodatage <= session.cree_le:
        raise RefusOperation(
            "L'heure de clôture est avant l'heure d'ouverture. "
            "Vérifie l'heure de l'appareil, puis clôture à nouveau."
        )
    avant = obtenir_caisse(session.id)
    cloture = Cloture.objects.create(session=session)
    for compte in donnees["comptes"]:
        Comptage.objects.create(cloture=cloture, **compte)
    if donnees["explication"]:
        Explication.objects.create(session=session, motif=donnees["explication"])
    apres = obtenir_caisse(session.id)
    publier("caisse.cloturee", apres)
    return Resultat("caisse", session.id, avant, apres)


def expliquer(donnees: dict) -> Resultat:
    session = _verrouiller(donnees["id"])
    if not Cloture.objects.filter(session=session).exists():
        raise RefusOperation("Cette caisse n'est pas encore clôturée.")
    avant = obtenir_caisse(session.id)
    Explication.objects.create(session=session, motif=donnees["motif"])
    return Resultat("caisse", session.id, avant, obtenir_caisse(session.id))
