from rest_framework import serializers


class ErreurApplicationSerializer(serializers.Serializer):
    nom = serializers.CharField(max_length=100)
    message = serializers.CharField(max_length=500, allow_blank=True)
    pile = serializers.CharField(max_length=5000, allow_blank=True)
    ecran = serializers.CharField(max_length=200)
    survenue_le = serializers.DateTimeField()
