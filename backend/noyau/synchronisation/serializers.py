from drf_spectacular.utils import PolymorphicProxySerializer, extend_schema_field
from rest_framework import serializers

from noyau.registre import registre

from .models import Operation


def _schema_des_donnees():
    """Décrit dans l'API la forme exacte des données de chaque type d'opération."""
    return PolymorphicProxySerializer(
        component_name="DonneesOperation",
        serializers=[o.serializer for m in registre.modules() for o in m.operations],
        resource_type_field_name=None,
    )


@extend_schema_field(_schema_des_donnees())
class DonneesField(serializers.DictField):
    pass


class OperationSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    type = serializers.CharField(max_length=100)
    version = serializers.IntegerField(min_value=1, max_value=1000)
    donnees = DonneesField()
    cree_le = serializers.DateTimeField()


class LotSerializer(serializers.Serializer):
    appareil_id = serializers.UUIDField()
    # L'auteur de la saisie : un appareil partagé n'envoie jamais les opérations d'un autre.
    utilisateur_id = serializers.UUIDField()
    operations = OperationSerializer(many=True, max_length=100)


class ResultatOperationSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    statut = serializers.ChoiceField(choices=Operation.Statut.choices)
    motif = serializers.CharField(allow_blank=True)


class ResultatLotSerializer(serializers.Serializer):
    resultats = ResultatOperationSerializer(many=True)


class ReferencesSerializer(serializers.Serializer):
    curseur = serializers.DateTimeField()
    jeux = serializers.DictField(child=serializers.ListField(child=serializers.DictField()))


class DepuisSerializer(serializers.Serializer):
    depuis = serializers.DateTimeField(required=False, default=None)
