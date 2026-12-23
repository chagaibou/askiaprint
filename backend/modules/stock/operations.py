from modules.catalogue.services import obtenir_prestations
from modules.depenses.services import annuler_depense, noter_depense
from noyau.evenements.services import publier
from noyau.organisations.services import boutique_existe
from noyau.registre import Resultat
from noyau.synchronisation.services import RefusOperation

from .models import Annulation, Article, Composition, LigneComposition, Nature, Saisie
from .niveaux import noter_mouvement, surveiller_le_seuil
from .serializers import ArticleSerializer, CompositionSerializer
from .services import decrire_saisie

CHAMPS_ARTICLE = (
    "nom",
    "famille",
    "unite",
    "conditionnement",
    "feuilles_par_rame",
    "seuil",
    "actif",
)


def creer_article(donnees: dict) -> Resultat:
    if Article.objects.filter(id=donnees["id"]).exists():
        raise RefusOperation("Cet article existe déjà.")
    article = Article.objects.create(**donnees)
    return Resultat("article", article.id, None, ArticleSerializer(article).data)


def modifier_article(donnees: dict) -> Resultat:
    article = Article.objects.select_for_update().filter(id=donnees["id"]).first()
    if article is None:
        raise RefusOperation("Cet article n'existe pas.")
    if article.version != donnees["version"]:
        raise RefusOperation("Cet article a été modifié entre-temps par quelqu'un d'autre.")
    avant = ArticleSerializer(article).data
    for champ in CHAMPS_ARTICLE:
        if champ in donnees:
            setattr(article, champ, donnees[champ])
    article.version += 1
    article.save()
    return Resultat("article", article.id, avant, ArticleSerializer(article).data)


def definir_composition(donnees: dict) -> Resultat:
    """Dit ce que consomme une prestation. Les ventes déjà faites ne changent pas."""
    prestation = obtenir_prestations([donnees["id"]]).get(donnees["id"])
    if prestation is None:
        raise RefusOperation("Cette prestation n'existe pas dans le catalogue.")
    articles = {ligne["article_id"] for ligne in donnees["lignes"]}
    if Article.objects.filter(id__in=articles).count() != len(articles):
        raise RefusOperation("Un de ces articles n'existe pas.")

    composition = Composition.objects.select_for_update().filter(id=donnees["id"]).first()
    if (composition.version if composition else 0) != donnees["version"]:
        raise RefusOperation("Ce réglage a été modifié entre-temps par quelqu'un d'autre.")
    avant = None
    if composition is None:
        composition = Composition.objects.create(id=donnees["id"], prestation_id=donnees["id"])
    else:
        avant = CompositionSerializer(composition).data
        composition.lignes.all().delete()
        composition.version += 1
        composition.save()
    for ligne in donnees["lignes"]:
        LigneComposition.objects.create(composition=composition, **ligne)
    # Le journal doit dire de quelle prestation il s'agit.
    apres = {**CompositionSerializer(composition).data, "prestation": prestation["nom"]}
    return Resultat("composition", composition.id, avant, apres)


def _verifier(donnees: dict) -> None:
    if Saisie.objects.filter(id=donnees["id"]).exists():
        raise RefusOperation("Cette saisie existe déjà.")
    if not boutique_existe(donnees["boutique_id"]):
        raise RefusOperation("Cette boutique n'existe pas.")
    if not Article.objects.filter(id=donnees["article_id"]).exists():
        raise RefusOperation("Cet article n'existe pas.")


def acheter(donnees: dict) -> Resultat:
    """Fait entrer l'article et, si l'argent sort maintenant, note la dépense qui va avec.

    Une seule saisie pour les deux : le même achat n'est donc pas compté deux fois.
    """
    _verifier(donnees)
    depense = donnees.pop("depense")
    if depense is not None:
        noter_depense(
            {**depense, "montant": donnees["montant"], "boutique_id": donnees["boutique_id"]},
            source_type="achat",
            source_id=donnees["id"],
        )
        donnees |= {"depense_id": depense["id"], "origine": depense["origine"]}
    saisie = Saisie.objects.create(nature=Nature.ACHAT, **donnees)
    noter_mouvement(saisie.boutique_id, saisie.article_id, saisie.quantite, "achat.recu", saisie.id)
    apres = decrire_saisie(saisie)
    publier("achat.recu", apres)
    return Resultat("saisie_stock", saisie.id, None, apres)


def sortir(donnees: dict) -> Resultat:
    """Une perte, ou un usage pour l'imprimerie elle-même."""
    _verifier(donnees)
    saisie = Saisie.objects.create(**donnees)
    noter_mouvement(
        saisie.boutique_id, saisie.article_id, -saisie.quantite, "sortie.validee", saisie.id
    )
    return Resultat("saisie_stock", saisie.id, None, decrire_saisie(saisie))


def compter(donnees: dict) -> Resultat:
    _verifier(donnees)
    with surveiller_le_seuil(donnees["article_id"], donnees["boutique_id"]):
        saisie = Saisie.objects.create(nature=Nature.COMPTAGE, **donnees)
    return Resultat("saisie_stock", saisie.id, None, decrire_saisie(saisie))


def annuler(donnees: dict) -> Resultat:
    # Le verrou empêche deux appareils d'annuler la même saisie en même temps.
    saisie = Saisie.objects.select_for_update().filter(id=donnees["id"]).first()
    if saisie is None:
        raise RefusOperation("Cette saisie n'existe pas.")
    if Annulation.objects.filter(saisie=saisie).exists():
        raise RefusOperation("Cette saisie est déjà annulée.")
    avant = decrire_saisie(saisie)
    with surveiller_le_seuil(saisie.article_id, saisie.boutique_id):
        # Un comptage annulé ne sert plus de point de départ : le niveau revient à l'ancien.
        Annulation.objects.create(saisie=saisie, motif=donnees["motif"])
    if saisie.depense_id:
        annuler_depense(saisie.depense_id, donnees["motif"])
    if saisie.nature != Nature.COMPTAGE:
        achat = saisie.nature == Nature.ACHAT
        noter_mouvement(
            saisie.boutique_id,
            saisie.article_id,
            -saisie.quantite if achat else saisie.quantite,
            "achat.annule" if achat else "sortie.annulee",
            saisie.id,
            cree_le=saisie.cree_le,
        )
    apres = decrire_saisie(saisie)
    if saisie.nature == Nature.ACHAT:
        publier("achat.annule", apres)
    return Resultat("saisie_stock", saisie.id, avant, apres)
