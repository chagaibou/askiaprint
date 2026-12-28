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
        # Annuler fait sortir de l'argent de la caisse : un vendeur le demande à un responsable.
        Permission("ventes.annuler", "Annuler une vente, avec un motif", RESPONSABLES),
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
