"""Service public du module Dépenses : la seule porte d'entrée pour les autres modules."""

from datetime import date, timedelta

from django.db.models import Q
from django.utils import timezone

from .models import Depense
from .serializers import DepenseSerializer

# De quoi afficher le mois en cours sans internet, même le 31.
JOURS_SUR_L_APPAREIL = 31


def _depenses():
    return Depense.objects.select_related("cree_par", "annulation__cree_par").order_by(
        "-cree_le", "id"
    )


def lister_depenses_du_mois(mois: date) -> list[dict]:
    depenses = _depenses().filter(cree_le__year=mois.year, cree_le__month=mois.month)
    return DepenseSerializer(depenses, many=True).data


def lister_depenses_recentes(modifies_depuis=None) -> list[dict]:
    """Les dépenses à garder sur l'appareil. `expire_le` dit quand il peut les oublier."""
    duree = timedelta(days=JOURS_SUR_L_APPAREIL)
    depenses = _depenses().filter(cree_le__gte=timezone.now() - duree)
    if modifies_depuis is not None:
        depenses = depenses.filter(
            Q(recue_le__gte=modifies_depuis) | Q(annulation__recue_le__gte=modifies_depuis)
        )
    return [
        {**DepenseSerializer(depense).data, "expire_le": (depense.cree_le + duree).isoformat()}
        for depense in depenses
    ]
