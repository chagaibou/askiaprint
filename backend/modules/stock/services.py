"""Service public du module Stock : la seule porte d'entrée pour les autres modules."""

from datetime import datetime, timedelta
from uuid import UUID

from django.db.models import Min, Q
from django.utils import timezone

from .models import Article, Composition, LigneComposition, Mouvement, Nature, Saisie
from .niveaux import dernier_comptage, niveau_article
from .serializers import ArticleAvecNiveauxSerializer, CompositionSerializer, SaisieSerializer

__all__ = ["SaisieSerializer", "lister_comptages_en_ecart", "niveau_article"]

JOURS_SUR_L_APPAREIL = 31
SAISIES_PAR_PAGE = 30


def decrire_saisie(saisie: Saisie) -> dict:
    saisie.attendu, saisie.premier = None, False
    if saisie.nature == Nature.COMPTAGE:
        lieu = (saisie.article_id, saisie.boutique_id)
        saisie.attendu = niveau_article(*lieu, avant=saisie.cree_le)
        saisie.premier = dernier_comptage(*lieu, avant=saisie.cree_le) is None
    return SaisieSerializer(saisie).data


def _saisies():
    return Saisie.objects.select_related("article", "cree_par", "annulation__cree_par").order_by(
        "-cree_le", "id"
    )


def lister_saisies_avant(article_id: UUID, avant) -> list[dict]:
    saisies = _saisies().filter(article_id=article_id, cree_le__lt=avant)
    return [decrire_saisie(saisie) for saisie in saisies[:SAISIES_PAR_PAGE]]


def lister_comptages_en_ecart(debut: datetime, fin: datetime) -> list[dict]:
    """Les comptages d'une période, `fin` non comprise, qui n'ont pas trouvé la quantité attendue.

    Seulement les articles consommés par une prestation : pour une colle, une baisse est normale.
    """
    comptages = _saisies().filter(
        nature=Nature.COMPTAGE,
        annulation__isnull=True,
        cree_le__gte=debut,
        cree_le__lt=fin,
        article_id__in=LigneComposition.objects.values("article_id"),
    )
    saisies = [decrire_saisie(comptage) for comptage in comptages]
    return [s for s in saisies if not s["premier"] and s["quantite"] != s["attendu"]]


def _articles_touches(depuis) -> dict:
    """Les articles dont le niveau a pu changer, avec l'heure du plus ancien changement."""
    comptages = Saisie.objects.filter(nature=Nature.COMPTAGE).filter(
        Q(recue_le__gte=depuis) | Q(annulation__recue_le__gte=depuis)
    )
    touches = {}
    for changements in (Mouvement.objects.filter(recu_le__gte=depuis), comptages):
        for article_id, instant in changements.values_list("article_id").annotate(Min("cree_le")):
            touches[article_id] = min(instant, touches.get(article_id, instant))
    return touches


def lister_saisies_recentes(modifies_depuis=None) -> list[dict]:
    """Les saisies à garder sur l'appareil. `expire_le` dit quand il peut les oublier."""
    duree = timedelta(days=JOURS_SUR_L_APPAREIL)
    saisies = _saisies().filter(cree_le__gte=timezone.now() - duree)
    if modifies_depuis is not None:
        modifiees = Q(recue_le__gte=modifies_depuis) | Q(annulation__recue_le__gte=modifies_depuis)
        # Une vente reçue en retard change l'écart des comptages faits après elle.
        for article_id, instant in _articles_touches(modifies_depuis).items():
            modifiees |= Q(nature=Nature.COMPTAGE, article_id=article_id, cree_le__gt=instant)
        saisies = saisies.filter(modifiees)
    return [
        {**decrire_saisie(saisie), "expire_le": (saisie.cree_le + duree).isoformat()}
        for saisie in saisies
    ]


def _niveaux(article: Article) -> list[dict]:
    boutiques = set(
        Mouvement.objects.filter(article=article).values_list("boutique_id", flat=True).distinct()
    ) | set(Saisie.objects.filter(article=article).values_list("boutique_id", flat=True).distinct())
    niveaux = []
    for boutique_id in sorted(boutiques):
        comptage = dernier_comptage(article.id, boutique_id)
        niveaux.append(
            {
                "boutique_id": boutique_id,
                "feuilles": niveau_article(article.id, boutique_id),
                "compte_le": comptage.cree_le if comptage else None,
            }
        )
    return niveaux


def lister_articles(modifies_depuis=None) -> list[dict]:
    articles = Article.objects.order_by("nom", "id")
    if modifies_depuis is not None:
        articles = articles.filter(
            Q(modifie_le__gte=modifies_depuis) | Q(id__in=_articles_touches(modifies_depuis))
        )
    fiches = []
    for article in articles:
        article.niveaux = _niveaux(article)
        fiches.append(ArticleAvecNiveauxSerializer(article).data)
    return fiches


def lister_compositions(modifies_depuis=None) -> list[dict]:
    compositions = Composition.objects.prefetch_related("lignes__article")
    if modifies_depuis is not None:
        compositions = compositions.filter(modifie_le__gte=modifies_depuis)
    return CompositionSerializer(compositions, many=True).data
