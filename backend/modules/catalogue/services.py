"""Service public du module Catalogue : la seule porte d'entrée pour les autres modules."""

from collections.abc import Iterable
from uuid import UUID

from .models import Prestation
from .serializers import PRIX_MAX, PrestationSerializer

__all__ = ["PRIX_MAX", "lister_prestations", "obtenir_prestations"]


def obtenir_prestations(ids: Iterable[UUID]) -> dict[UUID, dict]:
    """Les prestations demandées, même retirées de la vente. Une inconnue est absente."""
    prestations = Prestation.objects.filter(id__in=set(ids))
    return {p.id: PrestationSerializer(p).data for p in prestations}


def lister_prestations(modifies_depuis=None) -> list[dict]:
    prestations = Prestation.objects.order_by("nom", "id")
    if modifies_depuis is not None:
        prestations = prestations.filter(modifie_le__gte=modifies_depuis)
    return PrestationSerializer(prestations, many=True).data
