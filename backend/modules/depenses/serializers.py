from rest_framework import serializers

from .models import Annulation, Categorie, Depense, Origine

# Large pour une imprimerie, assez petit pour arrêter une faute de frappe.
MONTANT_MAX = 1_000_000_000


class DepenseAnnulationSerializer(serializers.ModelSerializer):
    par = serializers.CharField(source="cree_par.nom")

    class Meta:
        model = Annulation
        fields = ["motif", "par", "cree_le"]


class DepenseSerializer(serializers.ModelSerializer):
    boutique_id = serializers.UUIDField()
    par = serializers.CharField(source="cree_par.nom")
    annulation = DepenseAnnulationSerializer(allow_null=True)

    class Meta:
        model = Depense
        fields = [
            "id",
            "boutique_id",
            "categorie",
            "origine",
            "montant",
            "description",
            "source_type",
            "source_id",
            "cree_le",
            "par",
            "annulation",
        ]


class DepenseLieeSerializer(serializers.Serializer):
    """Une dépense portée par l'opération d'un autre module, qui donne montant et boutique."""

    id = serializers.UUIDField()
    categorie = serializers.ChoiceField(choices=Categorie.choices)
    origine = serializers.ChoiceField(choices=Origine.choices)
    description = serializers.CharField(max_length=200, allow_blank=True)

    def validate(self, donnees):
        if donnees["categorie"] == Categorie.AUTRE and not donnees["description"]:
            raise serializers.ValidationError("Il faut dire à quoi l'argent a servi.")
        if donnees["categorie"] == Categorie.REMISE and donnees["origine"] == Origine.HORS_CAISSE:
            raise serializers.ValidationError(
                "L'argent remis au propriétaire vient forcément de la caisse."
            )
        return donnees


class DepenseCreerSerializer(DepenseLieeSerializer):
    boutique_id = serializers.UUIDField()
    montant = serializers.IntegerField(min_value=1, max_value=MONTANT_MAX)


class DepenseAnnulerSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    motif = serializers.CharField(max_length=300)


class MoisSerializer(serializers.Serializer):
    # N'importe quel jour du mois demandé.
    mois = serializers.DateField()
