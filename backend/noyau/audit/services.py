from django.utils import timezone

from noyau.contexte import contexte_actuel

from .models import EntreeAudit


def enregistrer(action, objet_type, objet_id, avant=None, apres=None) -> EntreeAudit:
    """Ajoute une ligne au journal. L'acteur et l'appareil viennent du contexte.

    Les opérations synchronisées sont journalisées par le noyau : un module n'appelle
    cette fonction que pour une action qui ne passe pas par une opération.
    """
    contexte = contexte_actuel()
    acteur = contexte.utilisateur
    return EntreeAudit.objects.create(
        acteur=acteur,
        acteur_nom=acteur.nom if acteur else "Système",
        action=action,
        objet_type=objet_type,
        objet_id=objet_id,
        avant=avant,
        apres=apres,
        appareil_id=contexte.appareil_id,
        operation_id=contexte.operation_id,
        survenu_le=contexte.horodatage or timezone.now(),
    )
