"""Ce que la caisse fait quand un autre module annonce un mouvement d'argent."""

from .models import Mouvement, Moyen


def _noter(evenement, moyen: str, montant: int) -> None:
    donnees = evenement.donnees
    Mouvement.objects.create(
        boutique_id=donnees["boutique_id"],
        moyen=moyen,
        montant=montant,
        source_type=evenement.type,
        source_id=donnees["id"],
        # Pris dans l'événement : la caisse peut être allumée des mois après la vente.
        cree_le=evenement.cree_le,
        cree_par=evenement.cree_par,
        appareil_id=evenement.appareil_id,
    )


def encaisser_la_vente(evenement) -> None:
    _noter(evenement, evenement.donnees["mode_paiement"], evenement.donnees["total"])


def rembourser_la_vente(evenement) -> None:
    """L'argent sort au moment de l'annulation : une caisse déjà clôturée ne bouge pas."""
    _noter(evenement, evenement.donnees["mode_paiement"], -evenement.donnees["total"])


def sortir_l_argent(evenement) -> None:
    """Une dépense, ou de l'argent remis au propriétaire."""
    _suivre_la_sortie(evenement, -evenement.donnees["montant"])


def remettre_l_argent(evenement) -> None:
    """Une dépense annulée : l'argent revient au moment de l'annulation."""
    _suivre_la_sortie(evenement, evenement.donnees["montant"])


def _suivre_la_sortie(evenement, montant: int) -> None:
    origine = evenement.donnees["origine"]
    # Payé avec un autre argent : la caisse n'a pas bougé.
    if origine in Moyen.values:
        _noter(evenement, origine, montant)
