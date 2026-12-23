from noyau.evenements.services import publier
from noyau.organisations.services import boutique_existe
from noyau.registre import Resultat
from noyau.synchronisation.services import RefusOperation

from .models import Annulation, Categorie, Depense
from .serializers import DepenseSerializer


def _annoncer(depense: Depense, fait: str, donnees: dict) -> None:
    """Une remise au propriétaire a sa propre annonce.

    La caisse écoute les deux, car l'argent sort dans les deux cas. Les futures marges
    n'écouteront que « depense » : remettre la recette au propriétaire n'est pas une charge.
    """
    sujet = "remise" if depense.categorie == Categorie.REMISE else "depense"
    publier(f"{sujet}.{fait}", donnees)


def creer(donnees: dict) -> Resultat:
    """Enregistre de l'argent déjà sorti : le serveur ne juge ni le montant ni le moment."""
    if Depense.objects.filter(id=donnees["id"]).exists():
        raise RefusOperation("Cette dépense existe déjà.")
    if not boutique_existe(donnees["boutique_id"]):
        raise RefusOperation("Cette boutique n'existe pas.")
    depense = Depense.objects.create(**donnees)
    apres = DepenseSerializer(depense).data
    _annoncer(depense, "validee", apres)
    return Resultat("depense", depense.id, None, apres)


def annuler(donnees: dict) -> Resultat:
    # Le verrou empêche deux appareils d'annuler la même dépense en même temps.
    depense = Depense.objects.select_for_update().filter(id=donnees["id"]).first()
    if depense is None:
        raise RefusOperation("Cette dépense n'existe pas.")
    if Annulation.objects.filter(depense=depense).exists():
        raise RefusOperation("Cette dépense est déjà annulée.")
    avant = DepenseSerializer(depense).data
    Annulation.objects.create(depense=depense, motif=donnees["motif"])
    apres = DepenseSerializer(depense).data
    _annoncer(depense, "annulee", apres)
    return Resultat("depense", depense.id, avant, apres)
