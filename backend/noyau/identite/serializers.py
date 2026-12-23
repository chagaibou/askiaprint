from rest_framework import serializers

from noyau.registre import Role


class ConnexionSerializer(serializers.Serializer):
    identifiant = serializers.CharField(max_length=120)
    mot_de_passe = serializers.CharField(max_length=128, trim_whitespace=False)


class ReferenceNommeeSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    nom = serializers.CharField()


class MoiSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    nom = serializers.CharField()
    role = serializers.ChoiceField(choices=Role.choices)
    organisation = ReferenceNommeeSerializer()
    boutiques = ReferenceNommeeSerializer(many=True)
    permissions = serializers.ListField(child=serializers.CharField())
    modules = serializers.ListField(child=serializers.CharField())


class AppareilSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    nom = serializers.CharField(max_length=120)
    code = serializers.CharField(read_only=True)
