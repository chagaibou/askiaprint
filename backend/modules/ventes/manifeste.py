from noyau.registre import (
    Module,
    Permission,
    Reference,
    Role,
    TypeEvenement,
    TypeOperation,
)

from . import operations, services
from .serializers import VenteAnnulerSerializer, VenteCreerSerializer

RESPONSABLES = {Role.PROPRIETAIRE, Role.GERANT}
COMPTOIR = {*RESPONSABLES, Role.VENDEUR}

MODULE = Module(
    code="ventes",
    nom="Ventes",
    niveau=1,
    dependances=("catalogue",),
    permissions=(
        Permission("ventes.voir", "Voir les ventes", COMPTOIR),
        Permission("ventes.creer", "Encaisser une vente", COMPTOIR),
        # Contrôlée par l'écran de vente ; le serveur, lui, signale (voir operations.creer).
        Permission("ventes.sous_minimum", "Vendre sous le prix minimum", {Role.PROPRIETAIRE}),
        Permission("ventes.annuler", "Annuler sa propre vente, avec un motif", COMPTOIR),
        # Contrôlée dans operations.annuler, qui connaît le vendeur.
        Permission("ventes.annuler_toutes", "Annuler la vente d'un autre", RESPONSABLES),
    ),
    evenements=(TypeEvenement("vente.validee"), TypeEvenement("vente.annulee")),
    operations=(
        TypeOperation("vente.creer", "ventes.creer", VenteCreerSerializer, operations.creer),
        TypeOperation(
            "vente.annuler", "ventes.annuler", VenteAnnulerSerializer, operations.annuler
        ),
    ),
    references=(Reference("ventes", "ventes.voir", services.lister_ventes_recentes),),
    urls="modules.ventes.urls",
)
