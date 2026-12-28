from rest_framework import serializers

from modules.caisse.services import CaisseSerializer
from modules.depenses.services import Categorie
from modules.stock.services import SaisieSerializer
from modules.ventes.services import ModePaiement, VenteSerializer

from .periodes import Periode


class PeriodeSerializer(serializers.Serializer):
    periode = serializers.ChoiceField(choices=Periode.choices)


class CumulVentesSerializer(serializers.Serializer):
    total = serializers.IntegerField()
    nombre = serializers.IntegerField()
    prix_changes = serializers.IntegerField(help_text="Nombre de ventes à un autre prix.")
    # Négatif : on a vendu moins cher que les tarifs.
    ecart_tarifs = serializers.IntegerField()


class ModeVentesSerializer(serializers.Serializer):
    mode_paiement = serializers.ChoiceField(choices=ModePaiement.choices)
    total = serializers.IntegerField()


class JourVentesSerializer(serializers.Serializer):
    jour = serializers.DateField()
    total = serializers.IntegerField()
    nombre = serializers.IntegerField()


class PrestationVendueSerializer(serializers.Serializer):
    prestation_id = serializers.UUIDField()
    nom = serializers.CharField()
    quantite = serializers.IntegerField()
    total = serializers.IntegerField()


class VendeurSerializer(CumulVentesSerializer):
    nom = serializers.CharField()


class AnnulationsSerializer(serializers.Serializer):
    nombre = serializers.IntegerField()
    montant = serializers.IntegerField()
    dernieres = VenteSerializer(many=True)


class VentesPeriodeSerializer(CumulVentesSerializer):
    """Les ventes annulées ne comptent dans aucun chiffre, sauf `annulations`."""

    # La part de `total` à reverser à l'État. Les prestations, elles, sont hors taxe.
    montant_tva = serializers.IntegerField()
    par_mode = ModeVentesSerializer(many=True)
    par_jour = JourVentesSerializer(many=True)
    par_prestation = PrestationVendueSerializer(many=True)
    par_vendeur = VendeurSerializer(many=True)
    sous_minimum = serializers.IntegerField(help_text="Nombre de ventes sous le prix minimum.")
    dernieres_a_prix_change = VenteSerializer(many=True)
    # Faites pendant la période, même pour une vente plus ancienne.
    annulations = AnnulationsSerializer()


class CategorieDepensesSerializer(serializers.Serializer):
    categorie = serializers.ChoiceField(choices=Categorie.choices)
    total = serializers.IntegerField()


class DepensesPeriodeSerializer(serializers.Serializer):
    total = serializers.IntegerField()
    nombre = serializers.IntegerField()
    remis = serializers.IntegerField()
    par_categorie = CategorieDepensesSerializer(many=True)


class CaissePeriodeSerializer(serializers.Serializer):
    clotures = serializers.IntegerField()
    en_ecart = CaisseSerializer(many=True)


class StockPeriodeSerializer(serializers.Serializer):
    comptages_en_ecart = SaisieSerializer(many=True)


class AvantSerializer(serializers.Serializer):
    """La période d'avant, sur la même durée."""

    ventes = serializers.IntegerField()
    depenses = serializers.IntegerField(allow_null=True)


class TableauSerializer(serializers.Serializer):
    """Une partie vide (`null`) : son module n'est pas allumé."""

    ventes = VentesPeriodeSerializer()
    depenses = DepensesPeriodeSerializer(allow_null=True)
    caisse = CaissePeriodeSerializer(allow_null=True)
    stock = StockPeriodeSerializer(allow_null=True)
    avant = AvantSerializer()
