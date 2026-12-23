"""Service public du module Dépenses : la seule porte d'entrée pour les autres modules."""

from datetime import date, timedelta
from uuid import UUID

from django.db.models import Q
from django.utils import timezone

from . import operations
from .models import Categorie, Depense, Origine
from .serializers import MONTANT_MAX, DepenseLieeSerializer, DepenseSerializer

__all__ = [
    "MONTANT_MAX",
    "Categorie",
    "DepenseLieeSerializer",
    "Origine",
    "annuler_depense",
    "lister_depenses_du_mois",
    "lister_depenses_recentes",
    "noter_depense",
]

# De quoi afficher le mois en cours sans internet, même le 31.
JOURS_SUR_L_APPAREIL = 31


def noter_depense(donnees: dict, *, source_type: str, source_id: UUID) -> UUID:
    """Note la dépense causée par un autre module. La caisse en est avertie comme d'habitude."""
    resultat = operations.creer({**donnees, "source_type": source_type, "source_id": source_id})
    return resultat.objet_id


def annuler_depense(depense_id: UUID, motif: str) -> None:
    """Annule une dépense notée par `noter_depense`, avec ce qui l'a causée."""
    operations.annuler_liee(depense_id, motif)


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
