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
    AchatCreerSerializer,
    ArticleCreerSerializer,
    ArticleModifierSerializer,
    CompositionDefinirSerializer,
    ComptageCreerSerializer,
    SaisieAnnulerSerializer,
    SortieCreerSerializer,
)

COMPTOIR = {Role.PROPRIETAIRE, Role.GERANT}

MODULE = Module(
    code="stock",
    nom="Stock",
    niveau=1,
    dependances=("catalogue", "ventes", "depenses"),
    permissions=(
        Permission("stock.voir", "Voir le stock", COMPTOIR),
        # Un mauvais réglage cacherait une fuite : réservé au propriétaire.
        Permission(
            "stock.gerer", "Ajouter un article, dire ce que consomme une vente", {Role.PROPRIETAIRE}
        ),
        Permission("stock.acheter", "Noter un achat pour le stock", COMPTOIR),
        Permission("stock.sortir", "Noter une perte ou un usage sur place", COMPTOIR),
        Permission("stock.compter", "Compter le stock", COMPTOIR),
        Permission("stock.annuler", "Annuler une saisie de stock, avec un motif", COMPTOIR),
    ),
    evenements=(
        TypeEvenement("achat.recu"),
        TypeEvenement("achat.annule"),
        TypeEvenement("stock.mouvement"),
        TypeEvenement("stock.seuil_atteint"),
    ),
    abonnes=(
        # Ces codes disent ce qui a déjà été traité : les renommer retraiterait tout le passé.
        Abonne("stock.sortir_le_papier", "vente.validee", abonnes.sortir_le_papier),
        Abonne("stock.remettre_le_papier", "vente.annulee", abonnes.remettre_le_papier),
    ),
    operations=(
        TypeOperation(
            "article.creer", "stock.gerer", ArticleCreerSerializer, operations.creer_article
        ),
        TypeOperation(
            "article.modifier",
            "stock.gerer",
            ArticleModifierSerializer,
            operations.modifier_article,
        ),
        TypeOperation(
            "composition.definir",
            "stock.gerer",
            CompositionDefinirSerializer,
            operations.definir_composition,
        ),
        TypeOperation("achat.creer", "stock.acheter", AchatCreerSerializer, operations.acheter),
        TypeOperation("stock.sortir", "stock.sortir", SortieCreerSerializer, operations.sortir),
        TypeOperation(
            "stock.compter", "stock.compter", ComptageCreerSerializer, operations.compter
        ),
        TypeOperation(
            "stock.annuler", "stock.annuler", SaisieAnnulerSerializer, operations.annuler
        ),
    ),
    references=(
        Reference("stock_articles", "stock.voir", services.lister_articles),
        Reference("stock_compositions", "stock.voir", services.lister_compositions),
        Reference("stock_saisies", "stock.voir", services.lister_saisies_recentes),
    ),
    urls="modules.stock.urls",
)
