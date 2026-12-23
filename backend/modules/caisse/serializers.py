from rest_framework import serializers

from .models import Moyen

# Large pour une imprimerie, assez petit pour arrêter une faute de frappe.
MONTANT_MAX = 1_000_000_000


class LigneCaisseSerializer(serializers.Serializer):
    """L'état d'un moyen de paiement. `compte` et `ecart` sont vides avant la clôture."""

    moyen = serializers.ChoiceField(choices=Moyen.choices)
    attendu = serializers.IntegerField()
    # Dépenses et argent remis au propriétaire, déjà déduits de `attendu`.
    sorti = serializers.IntegerField()
    compte = serializers.IntegerField(allow_null=True)
    ecart = serializers.IntegerField(allow_null=True)


class SignatureSerializer(serializers.Serializer):
    par = serializers.CharField()
    le = serializers.DateTimeField()


class ExplicationSerializer(SignatureSerializer):
    motif = serializers.CharField()


class CumulSerializer(serializers.Serializer):
    nombre = serializers.IntegerField()
    montant = serializers.IntegerField()


class CaisseSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    boutique_id = serializers.UUIDField()
    fond = serializers.IntegerField()
    ouverture = SignatureSerializer()
    cloture = SignatureSerializer(allow_null=True)
    lignes = LigneCaisseSerializer(many=True)
    explications = ExplicationSerializer(many=True)
    # Faits avant la clôture mais reçus après : ils ont changé l'écart affiché ce soir-là.
    arrives_apres_cloture = CumulSerializer()
    # Faits entre cette clôture et l'ouverture suivante.
    caisse_fermee = CumulSerializer()


class CaisseOuvrirSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    boutique_id = serializers.UUIDField()
    fond = serializers.IntegerField(min_value=0, max_value=MONTANT_MAX)


class CompteSerializer(serializers.Serializer):
    moyen = serializers.ChoiceField(choices=Moyen.choices)
    montant = serializers.IntegerField(min_value=0, max_value=MONTANT_MAX)


class CaisseCloturerSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    # Un moyen absent compte pour zéro, sauf les espèces, toujours demandées.
    comptes = CompteSerializer(many=True, allow_empty=False, max_length=20)
    explication = serializers.CharField(max_length=300, allow_blank=True)

    def validate_comptes(self, comptes):
        moyens = [compte["moyen"] for compte in comptes]
        if len(moyens) != len(set(moyens)):
            raise serializers.ValidationError("Un moyen de paiement est compté deux fois.")
        if Moyen.ESPECES not in moyens:
            raise serializers.ValidationError("Il faut compter les espèces.")
        return comptes


class CaisseExpliquerSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    motif = serializers.CharField(max_length=300)


class AvantSerializer(serializers.Serializer):
    avant = serializers.DateTimeField()
