"""Ce que la caisse fait quand un autre module annonce un mouvement d'argent."""

from .models import Mouvement


def _noter(evenement, montant: int) -> None:
    donnees = evenement.donnees
    Mouvement.objects.create(
        boutique_id=donnees["boutique_id"],
        moyen=donnees["mode_paiement"],
        montant=montant,
        source_type=evenement.type,
        source_id=donnees["id"],
        # Pris dans l'événement : la caisse peut être allumée des mois après la vente.
        cree_le=evenement.cree_le,
        cree_par=evenement.cree_par,
        appareil_id=evenement.appareil_id,
    )


def encaisser_la_vente(evenement) -> None:
    _noter(evenement, evenement.donnees["total"])


def rembourser_la_vente(evenement) -> None:
    """L'argent sort au moment de l'annulation : une caisse déjà clôturée ne bouge pas."""
    _noter(evenement, -evenement.donnees["total"])
