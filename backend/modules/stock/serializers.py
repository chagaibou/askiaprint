from rest_framework import serializers

from modules.depenses.services import MONTANT_MAX, Categorie, DepenseLieeSerializer

from .models import (
    Annulation,
    Article,
    Composition,
    Conditionnement,
    Famille,
    LigneComposition,
    Nature,
    Saisie,
    Unite,
)

# 20 000 rames de 500 : large, mais arrête une faute de frappe.
FEUILLES_MAX = 10_000_000


class NiveauSerializer(serializers.Serializer):
    boutique_id = serializers.UUIDField()
    feuilles = serializers.IntegerField()
    # Le dernier comptage. Vide : cet article n'a jamais été compté.
    compte_le = serializers.DateTimeField(allow_null=True)


class ArticleSerializer(serializers.ModelSerializer):
    class Meta:
        model = Article
        fields = [
            "id",
            "nom",
            "famille",
            "unite",
            "conditionnement",
            "feuilles_par_rame",
            "seuil",
            "actif",
            "version",
        ]


class ArticleAvecNiveauxSerializer(ArticleSerializer):
    """La fiche gardée sur l'appareil. Une boutique absente n'a encore rien de cet article."""

    niveaux = NiveauSerializer(many=True)

    class Meta(ArticleSerializer.Meta):
        fields = [*ArticleSerializer.Meta.fields, "niveaux"]


class ArticleCreerSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    nom = serializers.CharField(max_length=120)
    # Absents des saisies d'un appareil pas encore mis à jour, qui ne connaît que le papier.
    famille = serializers.ChoiceField(choices=Famille.choices, required=False)
    unite = serializers.ChoiceField(choices=Unite.choices, required=False)
    conditionnement = serializers.ChoiceField(choices=Conditionnement.choices, required=False)
    feuilles_par_rame = serializers.IntegerField(min_value=1, max_value=100_000)
    seuil = serializers.IntegerField(min_value=0, max_value=FEUILLES_MAX, allow_null=True)
    actif = serializers.BooleanField()


class ArticleModifierSerializer(ArticleCreerSerializer):
    # La version que la personne avait sous les yeux en modifiant la fiche.
    version = serializers.IntegerField(min_value=1)


class LigneCompositionSerializer(serializers.ModelSerializer):
    article_id = serializers.UUIDField()
    designation = serializers.CharField(source="article.nom")

    class Meta:
        model = LigneComposition
        fields = ["article_id", "designation", "feuilles", "pour"]


class CompositionSerializer(serializers.ModelSerializer):
    lignes = LigneCompositionSerializer(many=True)

    class Meta:
        model = Composition
        fields = ["id", "version", "lignes"]


class LigneCompositionDefinirSerializer(serializers.Serializer):
    article_id = serializers.UUIDField()
    feuilles = serializers.IntegerField(min_value=1, max_value=10_000)
    pour = serializers.IntegerField(min_value=1, max_value=10_000)


class CompositionDefinirSerializer(serializers.Serializer):
    # L'identifiant de la prestation.
    id = serializers.UUIDField()
    # Zéro si cette prestation n'était pas encore réglée.
    version = serializers.IntegerField(min_value=0)
    lignes = LigneCompositionDefinirSerializer(many=True, max_length=10)

    def validate_lignes(self, lignes):
        articles = [ligne["article_id"] for ligne in lignes]
        if len(articles) != len(set(articles)):
            raise serializers.ValidationError("Le même article est cité deux fois.")
        return lignes


class SaisieAnnulationSerializer(serializers.ModelSerializer):
    par = serializers.CharField(source="cree_par.nom")

    class Meta:
        model = Annulation
        fields = ["motif", "par", "cree_le"]


class SaisieSerializer(serializers.ModelSerializer):
    boutique_id = serializers.UUIDField()
    article_id = serializers.UUIDField()
    designation = serializers.CharField(source="article.nom")
    unite = serializers.ChoiceField(source="article.unite", choices=Unite.choices)
    par = serializers.CharField(source="cree_par.nom")
    # Pour un comptage : les unités attendues à cet instant. L'écart est la différence.
    attendu = serializers.IntegerField(allow_null=True)
    # Le tout premier comptage donne le stock de départ : il n'a pas d'écart.
    premier = serializers.BooleanField()
    annulation = SaisieAnnulationSerializer(allow_null=True)

    class Meta:
        model = Saisie
        fields = [
            "id",
            "boutique_id",
            "article_id",
            "designation",
            "unite",
            "nature",
            "quantite",
            "motif",
            "montant",
            "fournisseur",
            "origine",
            "attendu",
            "premier",
            "cree_le",
            "par",
            "annulation",
        ]


class AchatCreerSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    boutique_id = serializers.UUIDField()
    article_id = serializers.UUIDField()
    quantite = serializers.IntegerField(min_value=1, max_value=FEUILLES_MAX)
    montant = serializers.IntegerField(min_value=1, max_value=MONTANT_MAX)
    fournisseur = serializers.CharField(max_length=120, allow_blank=True)
    # Vide si l'achat est déjà noté dans Dépenses, ou sera payé plus tard.
    depense = DepenseLieeSerializer(allow_null=True)

    def validate_depense(self, depense):
        if depense and depense["categorie"] not in (Categorie.PAPIER, Categorie.TONER):
            raise serializers.ValidationError("Un achat de stock est une dépense de fournitures.")
        return depense


class SortieCreerSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    boutique_id = serializers.UUIDField()
    article_id = serializers.UUIDField()
    nature = serializers.ChoiceField(choices=[Nature.PERTE, Nature.USAGE_INTERNE])
    quantite = serializers.IntegerField(min_value=1, max_value=FEUILLES_MAX)
    motif = serializers.CharField(max_length=300, allow_blank=True)


class ComptageCreerSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    boutique_id = serializers.UUIDField()
    article_id = serializers.UUIDField()
    quantite = serializers.IntegerField(min_value=0, max_value=FEUILLES_MAX)
    motif = serializers.CharField(max_length=300, allow_blank=True)


class SaisieAnnulerSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    motif = serializers.CharField(max_length=300)


class HistoriqueSerializer(serializers.Serializer):
    article = serializers.UUIDField()
    avant = serializers.DateTimeField()
