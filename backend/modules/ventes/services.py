"""Service public du module Ventes : la seule porte d'entrée pour les autres modules."""

from datetime import date, timedelta

from django.db.models import Q
from django.utils import timezone

from .models import Vente
from .serializers import VenteSerializer

# Aujourd'hui et les six jours d'avant restent sur l'appareil, pour travailler sans internet.
JOURS_SUR_L_APPAREIL = 7


def _ventes():
    return (
        Vente.objects.select_related("cree_par", "appareil", "annulation__cree_par")
        .prefetch_related("lignes")
        .order_by("-cree_le", "id")
    )


def lister_ventes_du_jour(jour: date) -> list[dict]:
    return VenteSerializer(_ventes().filter(cree_le__date=jour), many=True).data


def lister_ventes_recentes(modifies_depuis=None) -> list[dict]:
    """Les ventes à garder sur l'appareil. `expire_le` dit quand il peut les oublier."""
    premier_jour = timezone.localdate() - timedelta(days=JOURS_SUR_L_APPAREIL - 1)
    ventes = _ventes().filter(cree_le__date__gte=premier_jour)
    if modifies_depuis is not None:
        ventes = ventes.filter(
            Q(recue_le__gte=modifies_depuis) | Q(annulation__recue_le__gte=modifies_depuis)
        )
    duree = timedelta(days=JOURS_SUR_L_APPAREIL)
    return [
        {**VenteSerializer(vente).data, "expire_le": (vente.cree_le + duree).isoformat()}
        for vente in ventes
    ]
