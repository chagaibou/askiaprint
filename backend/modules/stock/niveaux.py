"""Le calcul du niveau. Il n'est jamais enregistré : il se déduit des comptages et mouvements.

    niveau = dernier comptage + mouvements depuis ce comptage

Partir du comptage, et non de tous les mouvements, règle le cas du téléphone hors ligne : une
vente de 16 h reçue à 20 h, après un comptage à 18 h, ne change pas le niveau (le papier
manquait déjà au comptage), mais elle corrige l'écart de ce comptage.
"""

from contextlib import contextmanager

from django.db.models import Sum

from noyau.evenements.services import publier

from .models import Article, Mouvement, Nature, Saisie


def dernier_comptage(article_id, boutique_id, avant=None) -> Saisie | None:
    comptages = Saisie.objects.filter(
        article_id=article_id,
        boutique_id=boutique_id,
        nature=Nature.COMPTAGE,
        annulation__isnull=True,
    )
    if avant is not None:
        comptages = comptages.filter(cree_le__lt=avant)
    return comptages.order_by("-cree_le", "-recue_le").first()


def niveau_article(article_id, boutique_id, avant=None) -> int:
    """Les feuilles présentes maintenant, ou juste avant un instant. Négatif : à recompter."""
    comptage = dernier_comptage(article_id, boutique_id, avant)
    mouvements = Mouvement.objects.filter(article_id=article_id, boutique_id=boutique_id)
    if comptage is not None:
        mouvements = mouvements.filter(cree_le__gte=comptage.cree_le)
    if avant is not None:
        mouvements = mouvements.filter(cree_le__lt=avant)
    depuis = mouvements.aggregate(total=Sum("quantite"))["total"] or 0
    return depuis + (comptage.quantite if comptage else 0)


@contextmanager
def surveiller_le_seuil(article_id, boutique_id):
    """Annonce le passage au seuil, une seule fois, quand le niveau descend jusqu'à lui."""
    seuil = Article.objects.values_list("seuil", flat=True).get(id=article_id)
    if seuil is None:
        yield
        return
    avant = niveau_article(article_id, boutique_id)
    yield
    apres = niveau_article(article_id, boutique_id)
    if avant > seuil >= apres:
        publier(
            "stock.seuil_atteint",
            {
                "article_id": str(article_id),
                "boutique_id": str(boutique_id),
                "niveau": apres,
                "seuil": seuil,
            },
        )


def noter_mouvement(boutique_id, article_id, quantite, source_type, source_id, **trace) -> None:
    """Fait entrer ou sortir du papier, et l'annonce. `trace` : qui, quand, quel appareil."""
    with surveiller_le_seuil(article_id, boutique_id):
        mouvement = Mouvement.objects.create(
            boutique_id=boutique_id,
            article_id=article_id,
            quantite=quantite,
            source_type=source_type,
            source_id=source_id,
            **trace,
        )
    publier(
        "stock.mouvement",
        {
            "id": str(mouvement.id),
            "boutique_id": str(boutique_id),
            "article_id": str(article_id),
            "quantite": quantite,
            "source_type": source_type,
            "source_id": str(source_id),
            "cree_le": mouvement.cree_le.isoformat(),
        },
    )
