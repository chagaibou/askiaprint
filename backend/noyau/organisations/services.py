from uuid import UUID

from django.db import transaction

from noyau.contexte import contexte_actuel
from noyau.registre import Module, registre

from .models import Boutique, ModuleActif, Organisation
from .serializers import ImprimerieSerializer


def modules_actifs() -> list[Module]:
    """Les modules allumés pour l'imprimerie en cours, noyau compris."""
    codes = set(ModuleActif.objects.values_list("code", flat=True))
    return [m for m in registre.modules() if m.niveau == 0 or m.code in codes]


@transaction.atomic
def activer_module(code: str) -> None:
    """Allume un module et ceux dont il dépend."""
    module = registre.module(code)
    if module is None:
        raise ValueError(f"Le module « {code} » n'existe pas.")
    for dependance in module.dependances:
        activer_module(dependance)
    ModuleActif.objects.get_or_create(code=code)


def lire_imprimerie(modifies_depuis=None) -> list[dict]:
    """Une seule fiche : le nom et les coordonnées, gardés sur l'appareil pour les reçus."""
    imprimeries = Organisation.objects.filter(id=contexte_actuel().organisation_id)
    if modifies_depuis is not None:
        imprimeries = imprimeries.filter(modifie_le__gte=modifies_depuis)
    return ImprimerieSerializer(imprimeries, many=True).data


def boutique_existe(boutique_id: UUID) -> bool:
    """Vrai si la boutique appartient à l'imprimerie en cours."""
    return Boutique.objects.filter(id=boutique_id).exists()


def verrouiller_boutique(boutique_id: UUID) -> bool:
    """Fait passer une par une, jusqu'à la fin de la transaction, les opérations d'une boutique.

    Renvoie False si la boutique n'appartient pas à l'imprimerie en cours. Une vente, qui
    cite seulement la boutique, n'est pas retenue par ce verrou.
    """
    boutiques = Boutique.objects.select_for_update(no_key=True)
    return boutiques.filter(id=boutique_id).first() is not None
