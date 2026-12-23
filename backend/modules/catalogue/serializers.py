from rest_framework import serializers

from .models import Prestation

PRIX_MAX = 100_000_000


class PrestationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Prestation
        fields = ["id", "nom", "prix_unitaire", "favori", "actif", "version"]


class PrestationCreerSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    nom = serializers.CharField(max_length=120)
    prix_unitaire = serializers.IntegerField(min_value=1, max_value=PRIX_MAX)
    favori = serializers.BooleanField()
    actif = serializers.BooleanField()


class PrestationModifierSerializer(PrestationCreerSerializer):
    # La version que la personne avait sous les yeux en modifiant la fiche.
    version = serializers.IntegerField(min_value=1)
