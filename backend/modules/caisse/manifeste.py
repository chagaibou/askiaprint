from noyau.registre import (
    Abonne,
    Module,
    Permission,
    Reference,
    Role,
    TypeEvenement,
    TypeOperation,
)

from . import abonnes, operations, services
from .serializers import (
    CaisseCloturerSerializer,
    CaisseExpliquerSerializer,
    CaisseOuvrirSerializer,
)

COMPTOIR = {Role.PROPRIETAIRE, Role.GERANT, Role.VENDEUR}

MODULE = Module(
    code="caisse",
    nom="Caisse",
    niveau=1,
    dependances=("ventes",),
    permissions=(
        Permission("caisse.voir", "Voir les caisses et leurs écarts", COMPTOIR),
        Permission("caisse.ouvrir", "Ouvrir la caisse", COMPTOIR),
        Permission("caisse.cloturer", "Clôturer la caisse et expliquer un écart", COMPTOIR),
    ),
    evenements=(TypeEvenement("caisse.ouverte"), TypeEvenement("caisse.cloturee")),
    abonnes=(
        Abonne("caisse.encaisser_la_vente", "vente.validee", abonnes.encaisser_la_vente),
        Abonne("caisse.rembourser_la_vente", "vente.annulee", abonnes.rembourser_la_vente),
        # Dépenses peut rester éteint : ces annonces n'arrivent alors jamais.
        Abonne("caisse.sortir_la_depense", "depense.validee", abonnes.sortir_l_argent),
        Abonne("caisse.remettre_la_depense", "depense.annulee", abonnes.remettre_l_argent),
        Abonne("caisse.sortir_la_remise", "remise.validee", abonnes.sortir_l_argent),
        Abonne("caisse.remettre_la_remise", "remise.annulee", abonnes.remettre_l_argent),
    ),
    operations=(
        TypeOperation("caisse.ouvrir", "caisse.ouvrir", CaisseOuvrirSerializer, operations.ouvrir),
        TypeOperation(
            "caisse.cloturer", "caisse.cloturer", CaisseCloturerSerializer, operations.cloturer
        ),
        TypeOperation(
            "caisse.expliquer", "caisse.cloturer", CaisseExpliquerSerializer, operations.expliquer
        ),
    ),
    references=(Reference("caisses", "caisse.voir", services.lister_caisses_recentes),),
    urls="modules.caisse.urls",
)
