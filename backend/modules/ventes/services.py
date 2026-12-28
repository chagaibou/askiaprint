"""Service public du module Ventes : la seule porte d'entrée pour les autres modules."""

from datetime import date, datetime, timedelta

from django.db.models import Count, F, Q, Sum
from django.db.models.functions import TruncDate
from django.utils import timezone

from modules.catalogue.services import obtenir_prestations

from .models import Ligne, ModePaiement, Vente
from .serializers import VenteSerializer

__all__ = [
    "ModePaiement",
    "VenteSerializer",
    "cumuler_ventes",
    "detailler_ventes",
    "lister_ventes_du_jour",
    "lister_ventes_recentes",
]

# Aujourd'hui et les six jours d'avant restent sur l'appareil, pour travailler sans internet.
JOURS_SUR_L_APPAREIL = 7
# Les totaux portent sur toute la période ; seules les listes sont coupées.
VENTES_LISTEES = 20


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


def _valides(debut: datetime, fin: datetime):
    return Vente.objects.filter(cree_le__gte=debut, cree_le__lt=fin, annulation__isnull=True)


def _lignes(ventes):
    return Ligne.objects.filter(vente__in=ventes)


def _a_prix_change(ventes):
    return _lignes(ventes).exclude(prix_unitaire=F("prix_catalogue"))


# Le même calcul que `resumer` dans l'application. Négatif : vendu moins cher que les tarifs.
ECART_TARIFS = Sum(F("quantite") * (F("prix_unitaire") - F("prix_catalogue")))


def cumuler_ventes(debut: datetime, fin: datetime) -> dict:
    """Les ventes d'une période, `fin` non comprise. Une vente annulée ne compte pas."""
    ventes = _valides(debut, fin)
    changes = _a_prix_change(ventes).aggregate(
        nombre=Count("vente", distinct=True), ecart=ECART_TARIFS
    )
    cumul = ventes.aggregate(total=Sum("total"), tva=Sum("montant_tva"), nombre=Count("id"))
    return {
        "total": cumul["total"] or 0,
        "montant_tva": cumul["tva"] or 0,
        "nombre": cumul["nombre"],
        "prix_changes": changes["nombre"],
        "ecart_tarifs": changes["ecart"] or 0,
    }


def detailler_ventes(debut: datetime, fin: datetime) -> dict:
    """Le cumul, réparti par moyen de paiement, jour, prestation et vendeur."""
    ventes = _valides(debut, fin)
    annulees = _ventes().filter(annulation__cree_le__gte=debut, annulation__cree_le__lt=fin)
    return {
        **cumuler_ventes(debut, fin),
        "par_mode": list(ventes.values("mode_paiement").annotate(total=Sum("total"))),
        "par_jour": _par_jour(ventes, debut, fin),
        "par_prestation": _par_prestation(ventes),
        "par_vendeur": _par_vendeur(ventes),
        "sous_minimum": _lignes(ventes)
        .filter(prix_unitaire__lt=F("prix_minimum"))
        .aggregate(nombre=Count("vente", distinct=True))["nombre"],
        "dernieres_a_prix_change": _decrire_quelques(
            _ventes().filter(id__in=_a_prix_change(ventes).values("vente"))
        ),
        "annulations": {
            "nombre": annulees.count(),
            "montant": annulees.aggregate(montant=Sum("total"))["montant"] or 0,
            "dernieres": _decrire_quelques(annulees.order_by("-annulation__cree_le", "id")),
        },
    }


def _decrire_quelques(ventes) -> list[dict]:
    return VenteSerializer(ventes[:VENTES_LISTEES], many=True).data


def _par_jour(ventes, debut: datetime, fin: datetime) -> list[dict]:
    """Un jour sans vente est présent, à zéro : c'est aussi une information."""
    cumuls = {
        ligne["jour"]: ligne
        for ligne in ventes.values(jour=TruncDate("cree_le")).annotate(
            total=Sum("total"), nombre=Count("id")
        )
    }
    premier = timezone.localdate(debut)
    jours = (premier + timedelta(days=rang) for rang in range((fin - debut).days))
    return [cumuls.get(jour, {"jour": jour, "total": 0, "nombre": 0}) for jour in jours]


def _par_prestation(ventes) -> list[dict]:
    """La plus vendue d'abord, en FCFA, sous son nom d'aujourd'hui."""
    cumuls = list(
        _lignes(ventes)
        .values("prestation_id")
        .annotate(quantite=Sum("quantite"), total=Sum("montant"))
        .order_by("-total", "prestation_id")
    )
    prestations = obtenir_prestations(cumul["prestation_id"] for cumul in cumuls)
    return [{**cumul, "nom": prestations[cumul["prestation_id"]]["nom"]} for cumul in cumuls]


def _par_vendeur(ventes) -> list[dict]:
    changes = {
        ligne["vente__cree_par"]: ligne
        for ligne in _a_prix_change(ventes)
        .values("vente__cree_par")
        .annotate(nombre=Count("vente", distinct=True), ecart=ECART_TARIFS)
    }
    aucun = {"nombre": 0, "ecart": 0}
    return [
        {
            "nom": vendeur["cree_par__nom"],
            "total": vendeur["somme"],
            "nombre": vendeur["nombre"],
            "prix_changes": changes.get(vendeur["cree_par"], aucun)["nombre"],
            "ecart_tarifs": changes.get(vendeur["cree_par"], aucun)["ecart"],
        }
        for vendeur in ventes.values("cree_par", "cree_par__nom")
        .annotate(somme=Sum("total"), nombre=Count("id"))
        .order_by("-somme", "cree_par__nom")
    ]
