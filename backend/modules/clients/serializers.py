from rest_framework import serializers

from .models import Client


class ClientSerializer(serializers.ModelSerializer):
    class Meta:
        model = Client
        fields = ["id", "nom", "telephone", "note", "version"]


class ClientCreerSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    nom = serializers.CharField(max_length=120)
    telephone = serializers.CharField(max_length=30, allow_blank=True)
    note = serializers.CharField(max_length=500, allow_blank=True)


class ClientModifierSerializer(ClientCreerSerializer):
    # La version que la personne avait sous les yeux en modifiant la fiche.
    version = serializers.IntegerField(min_value=1)
