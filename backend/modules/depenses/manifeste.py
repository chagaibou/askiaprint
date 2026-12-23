from noyau.registre import (
    Module,
    Permission,
    Reference,
    Role,
    TypeEvenement,
    TypeOperation,
)

from . import operations, services
from .serializers import DepenseAnnulerSerializer, DepenseCreerSerializer

COMPTOIR = {Role.PROPRIETAIRE, Role.GERANT}

MODULE = Module(
    code="depenses",
    nom="Dépenses",
    niveau=1,
    permissions=(
        Permission("depenses.voir", "Voir les dépenses", COMPTOIR),
        Permission("depenses.creer", "Noter une dépense ou une remise d'argent", COMPTOIR),
        Permission("depenses.annuler", "Annuler une dépense, avec un motif", COMPTOIR),
    ),
    evenements=(
        TypeEvenement("depense.validee"),
        TypeEvenement("depense.annulee"),
        TypeEvenement("remise.validee"),
        TypeEvenement("remise.annulee"),
    ),
    operations=(
        TypeOperation("depense.creer", "depenses.creer", DepenseCreerSerializer, operations.creer),
        TypeOperation(
            "depense.annuler", "depenses.annuler", DepenseAnnulerSerializer, operations.annuler
        ),
    ),
    references=(Reference("depenses", "depenses.voir", services.lister_depenses_recentes),),
    urls="modules.depenses.urls",
)
