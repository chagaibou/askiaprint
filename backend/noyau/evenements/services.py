from uuid import UUID

from django.db import transaction

from noyau.contexte import contexte_actuel, ouvrir_contexte
from noyau.organisations.services import modules_actifs
from noyau.registre import Abonne, registre

from .models import Evenement, TraitementEvenement


def publier(type_: str, donnees: dict, version: int = 1) -> Evenement:
    """Annonce un fait accompli à tous les modules allumés qui l'écoutent.

    L'émetteur ne sait pas qui écoute : c'est ce qui permet d'ajouter un module plus
    tard sans le modifier.
    """
    if registre.evenement(type_, version) is None:
        raise ValueError(f"Événement non déclaré : {type_} v{version}.")
    evenement = Evenement.objects.create(type=type_, version=version, donnees=donnees)

    from .tasks import traiter_en_differe

    actifs = {m.code for m in modules_actifs()}
    for module, abonne in registre.abonnes(type_):
        if module.code not in actifs:
            continue
        if abonne.differe:
            # La tâche est écrite dans la même transaction : pas d'événement perdu.
            traiter_en_differe.defer(
                organisation_id=str(contexte_actuel().organisation_id),
                evenement_id=str(evenement.id),
                abonne=abonne.code,
            )
        else:
            traiter(evenement, abonne)
    return evenement


@transaction.atomic
def traiter(evenement: Evenement, abonne: Abonne) -> bool:
    """Exécute un abonné une seule fois par événement. Renvoie False si c'était déjà fait."""
    _, nouveau = TraitementEvenement.objects.get_or_create(evenement=evenement, abonne=abonne.code)
    if nouveau:
        abonne.fonction(evenement)
    return nouveau


def traiter_par_code(organisation_id: UUID, evenement_id: UUID, code_abonne: str) -> bool:
    """Point d'entrée du worker, qui ne reçoit que des identifiants."""
    trouve = registre.abonne(code_abonne)
    if trouve is None:
        raise ValueError(f"Abonné inconnu : {code_abonne}.")
    with ouvrir_contexte(organisation_id):
        return traiter(Evenement.objects.get(id=evenement_id), trouve[1])


def rejouer(code_abonne: str) -> int:
    """Fait relire à un abonné l'historique de l'imprimerie en cours.

    Un module de la V2 calcule ainsi ses données sur le passé (marges des 6 derniers mois).
    """
    trouve = registre.abonne(code_abonne)
    if trouve is None:
        raise ValueError(f"Abonné inconnu : {code_abonne}.")
    _, abonne = trouve
    historique = Evenement.objects.filter(type=abonne.evenement).order_by("publie_le", "id")
    return sum(traiter(evenement, abonne) for evenement in historique.iterator())
