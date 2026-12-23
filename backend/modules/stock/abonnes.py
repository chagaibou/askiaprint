"""Ce que le stock fait quand une vente est annoncée."""

from collections import Counter

from .models import LigneComposition, Mouvement
from .niveaux import noter_mouvement


def _feuilles(quantite: int, ligne: LigneComposition) -> int:
    """Arrondi vers le haut : 5 pages en recto verso prennent 3 feuilles."""
    return -(-quantite * ligne.feuilles // ligne.pour)


def sortir_le_papier(evenement) -> None:
    """Une prestation sans réglage ne sort rien : la vente n'est jamais bloquée par le stock."""
    vente = evenement.donnees
    vendues = [(ligne["prestation_id"], ligne["quantite"]) for ligne in vente["lignes"]]
    compositions = LigneComposition.objects.filter(
        composition_id__in={prestation for prestation, _ in vendues}
    )
    sorties = Counter()
    for composee in compositions:
        for prestation, quantite in vendues:
            if str(composee.composition_id) == str(prestation):
                sorties[composee.article_id] += _feuilles(quantite, composee)
    # Toujours dans le même ordre : c'est aussi celui du journal des événements.
    for article_id, feuilles in sorted(sorties.items()):
        noter_mouvement(
            vente["boutique_id"],
            article_id,
            -feuilles,
            evenement.type,
            vente["id"],
            cree_le=evenement.cree_le,
            cree_par=evenement.cree_par,
            appareil_id=evenement.appareil_id,
        )


def remettre_le_papier(evenement) -> None:
    """Remet ce qui était sorti, même si le réglage de la prestation a changé depuis."""
    sorties = Mouvement.objects.filter(
        source_type="vente.validee", source_id=evenement.donnees["id"]
    )
    for sortie in sorties.order_by("article_id"):
        noter_mouvement(
            sortie.boutique_id,
            sortie.article_id,
            -sortie.quantite,
            evenement.type,
            sortie.source_id,
            cree_le=sortie.cree_le,
            cree_par=evenement.cree_par,
            appareil_id=evenement.appareil_id,
        )
