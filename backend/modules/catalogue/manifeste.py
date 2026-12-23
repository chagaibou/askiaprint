from noyau.registre import (
    Module,
    Permission,
    Reference,
    Role,
    TypeEvenement,
    TypeOperation,
)

from . import operations, services
from .serializers import PrestationCreerSerializer, PrestationModifierSerializer

TOUS = {Role.PROPRIETAIRE, Role.GERANT, Role.OPERATEUR}

MODULE = Module(
    code="catalogue",
    nom="Catalogue",
    niveau=1,
    permissions=(
        Permission("catalogue.voir", "Voir les prestations et leurs prix", TOUS),
        # Changer un prix change la recette attendue : réservé au propriétaire.
        Permission(
            "catalogue.gerer", "Ajouter une prestation, changer un prix", {Role.PROPRIETAIRE}
        ),
    ),
    evenements=(TypeEvenement("prestation.creee"), TypeEvenement("prestation.modifiee")),
    operations=(
        TypeOperation(
            "prestation.creer", "catalogue.gerer", PrestationCreerSerializer, operations.creer
        ),
        TypeOperation(
            "prestation.modifier",
            "catalogue.gerer",
            PrestationModifierSerializer,
            operations.modifier,
        ),
    ),
    references=(Reference("prestations", "catalogue.voir", services.lister_prestations),),
    urls="modules.catalogue.urls",
)
