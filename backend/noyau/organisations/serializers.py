from rest_framework import serializers

from .models import Organisation


class ImprimerieSerializer(serializers.ModelSerializer):
    class Meta:
        model = Organisation
        fields = ["id", "nom", "adresse", "telephone", "version"]


class ImprimerieModifierSerializer(serializers.Serializer):
    nom = serializers.CharField(max_length=120)
    adresse = serializers.CharField(max_length=200, allow_blank=True)
    telephone = serializers.CharField(max_length=60, allow_blank=True)
    # La version que la personne avait sous les yeux en modifiant la fiche.
    version = serializers.IntegerField(min_value=1)
