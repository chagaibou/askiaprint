from .organisations import operations, services
from .organisations.serializers import ImprimerieModifierSerializer
from .registre import Module, Permission, Reference, Role, TypeEvenement, TypeOperation

NOYAU = Module(
    code="noyau",
    nom="Noyau",
    niveau=0,
    permissions=(
        Permission("audit.voir", "Consulter le journal", {Role.PROPRIETAIRE}),
        Permission("imprimerie.voir", "Voir le nom et les coordonnées de l'imprimerie", set(Role)),
        Permission("imprimerie.gerer", "Changer ces informations", {Role.PROPRIETAIRE}),
    ),
    evenements=(TypeEvenement("imprimerie.modifiee"),),
    operations=(
        TypeOperation(
            "imprimerie.modifier",
            "imprimerie.gerer",
            ImprimerieModifierSerializer,
            operations.modifier,
        ),
    ),
    references=(Reference("imprimerie", "imprimerie.voir", services.lire_imprimerie),),
)
