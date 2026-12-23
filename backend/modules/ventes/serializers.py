from rest_framework import serializers

from modules.catalogue.services import PRIX_MAX

from .models import Annulation, Ligne, ModePaiement, Vente


class LigneSerializer(serializers.ModelSerializer):
    prestation_id = serializers.UUIDField()

    class Meta:
        model = Ligne
        fields = [
            "prestation_id",
            "designation",
            "quantite",
            "prix_unitaire",
            "prix_catalogue",
            "prix_minimum",
            "taux_tva",
            "montant",
        ]


class AnnulationSerializer(serializers.ModelSerializer):
    par = serializers.CharField(source="cree_par.nom")

    class Meta:
        model = Annulation
        fields = ["motif", "par", "cree_le"]


class VenteSerializer(serializers.ModelSerializer):
    boutique_id = serializers.UUIDField()
    vendeur = serializers.CharField(source="cree_par.nom")
    appareil = serializers.CharField(source="appareil.code")
    lignes = LigneSerializer(many=True)
    annulation = AnnulationSerializer(allow_null=True)

    class Meta:
        model = Vente
        fields = [
            "id",
            "boutique_id",
            "mode_paiement",
            "reference_externe",
            "total",
            "cree_le",
            "vendeur",
            "appareil",
            "lignes",
            "annulation",
        ]


class LigneCreerSerializer(serializers.Serializer):
    prestation_id = serializers.UUIDField()
    quantite = serializers.IntegerField(min_value=1, max_value=999_999)
    prix_unitaire = serializers.IntegerField(min_value=1, max_value=PRIX_MAX)


class VenteCreerSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    boutique_id = serializers.UUIDField()
    mode_paiement = serializers.ChoiceField(choices=ModePaiement.choices)
    reference_externe = serializers.CharField(max_length=60, allow_blank=True)
    lignes = LigneCreerSerializer(many=True, allow_empty=False, max_length=50)


class VenteAnnulerSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    motif = serializers.CharField(max_length=300)


class JourSerializer(serializers.Serializer):
    jour = serializers.DateField()
