"""Service public du module Dépenses : la seule porte d'entrée pour les autres modules."""

from datetime import date, datetime, timedelta
from uuid import UUID

from django.db.models import Count, Q, Sum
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
    "resumer_depenses",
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


def resumer_depenses(debut: datetime, fin: datetime) -> dict:
    """Les dépenses d'une période, `fin` non comprise.

    Même règle que `resumer` dans l'application : une dépense annulée ne compte pas, et
    l'argent remis au propriétaire compte à part.
    """
    valides = Depense.objects.filter(cree_le__gte=debut, cree_le__lt=fin, annulation__isnull=True)
    charges = valides.exclude(categorie=Categorie.REMISE)
    cumul = charges.aggregate(total=Sum("montant"), nombre=Count("id"))
    remis = valides.filter(categorie=Categorie.REMISE).aggregate(total=Sum("montant"))
    return {
        "total": cumul["total"] or 0,
        "nombre": cumul["nombre"],
        "remis": remis["total"] or 0,
        "par_categorie": list(
            charges.values("categorie").annotate(total=Sum("montant")).order_by("-total")
        ),
    }
