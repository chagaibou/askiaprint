"""Les périodes du tableau de bord, et celle à laquelle chacune se compare."""

from dataclasses import dataclass
from datetime import datetime, time, timedelta

from django.db import models
from django.utils import timezone


class Periode(models.TextChoices):
    JOUR = "jour", "Aujourd'hui"
    SEMAINE = "semaine", "7 derniers jours"
    MOIS = "mois", "Ce mois"
    MOIS_DERNIER = "mois_dernier", "Mois dernier"


@dataclass(frozen=True)
class Bornes:
    """`fin` et `avant_fin` ne sont pas comprises."""

    debut: datetime
    fin: datetime
    avant_debut: datetime
    avant_fin: datetime


def bornes(periode: str, maintenant: datetime | None = None) -> Bornes:
    """Une période en cours se compare à la même durée d'avant, pas à une période entière.

    À 10 h, « aujourd'hui » se compare à hier jusqu'à 10 h : la matinée ne paraît pas mauvaise.
    """
    maintenant = timezone.localtime(maintenant)
    minuit = datetime.combine(maintenant.date(), time.min, tzinfo=maintenant.tzinfo)
    # Jusqu'à minuit, et non maintenant : l'horloge d'un téléphone peut avancer un peu.
    demain = minuit + timedelta(days=1)
    ce_mois = minuit.replace(day=1)
    mois_dernier = _mois_precedent(ce_mois)

    if periode == Periode.JOUR:
        duree = timedelta(days=1)
        return Bornes(minuit, demain, minuit - duree, maintenant - duree)
    if periode == Periode.SEMAINE:
        duree = timedelta(days=7)
        debut = demain - duree
        return Bornes(debut, demain, debut - duree, maintenant - duree)
    if periode == Periode.MOIS:
        # Le 31 mars se compare à tout février, sans déborder sur mars.
        avant_fin = min(mois_dernier + (maintenant - ce_mois), ce_mois)
        return Bornes(ce_mois, demain, mois_dernier, avant_fin)
    return Bornes(mois_dernier, ce_mois, _mois_precedent(mois_dernier), mois_dernier)


def _mois_precedent(premier_du_mois: datetime) -> datetime:
    return (premier_du_mois - timedelta(days=1)).replace(day=1)
