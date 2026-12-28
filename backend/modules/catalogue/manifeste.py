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

MODULE = Module(
    code="catalogue",
    nom="Catalogue",
    niveau=1,
    permissions=(
        # Donne les prix à l'écran de vente, donc à toute personne qui vend.
        Permission("catalogue.voir", "Connaître les prestations et leurs prix", set(Role)),
        Permission(
            "catalogue.consulter",
            "Ouvrir l'écran des tarifs",
            {Role.PROPRIETAIRE, Role.GERANT, Role.OPERATEUR},
        ),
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
