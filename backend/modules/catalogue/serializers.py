from rest_framework import serializers

from .models import Prestation

PRIX_MAX = 100_000_000


class PrestationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Prestation
        fields = ["id", "nom", "prix_unitaire", "prix_minimum", "favori", "actif", "version"]


class PrestationCreerSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    nom = serializers.CharField(max_length=120)
    prix_unitaire = serializers.IntegerField(min_value=1, max_value=PRIX_MAX)
    # Absent des saisies d'un appareil pas encore mis à jour : le minimum reste alors inchangé.
    prix_minimum = serializers.IntegerField(
        min_value=1, max_value=PRIX_MAX, allow_null=True, required=False
    )
    favori = serializers.BooleanField()
    actif = serializers.BooleanField()

    def validate(self, donnees):
        minimum = donnees.get("prix_minimum")
        if minimum is not None and minimum > donnees["prix_unitaire"]:
            raise serializers.ValidationError("Le prix minimum dépasse le prix de départ.")
        return donnees


class PrestationModifierSerializer(PrestationCreerSerializer):
    # La version que la personne avait sous les yeux en modifiant la fiche.
    version = serializers.IntegerField(min_value=1)
