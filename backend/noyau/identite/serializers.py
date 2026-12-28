import re

from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as ErreurDjango
from django.core.validators import validate_email
from rest_framework import serializers

from noyau.registre import Role

from .models import Utilisateur, normaliser_identifiant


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
    mot_de_passe_provisoire = serializers.BooleanField()


class AppareilSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    nom = serializers.CharField(max_length=120)
    code = serializers.CharField(read_only=True)


class MotDePasseSerializer(serializers.Serializer):
    """`ancien` n'est pas demandé à qui vient de se connecter avec un mot de passe provisoire."""

    ancien = serializers.CharField(max_length=128, trim_whitespace=False, required=False)
    nouveau = serializers.CharField(max_length=128, trim_whitespace=False)

    def validate(self, donnees):
        personne = self.context["utilisateur"]
        if not personne.mot_de_passe_provisoire and not personne.check_password(
            donnees.get("ancien", "")
        ):
            raise serializers.ValidationError({"ancien": "Le mot de passe actuel est incorrect."})
        if personne.check_password(donnees["nouveau"]):
            raise serializers.ValidationError(
                {"nouveau": "Le nouveau mot de passe doit être différent de l'ancien."}
            )
        try:
            validate_password(donnees["nouveau"], personne)
        except ErreurDjango as erreur:
            raise serializers.ValidationError({"nouveau": erreur.messages}) from erreur
        return donnees


class EmployeSerializer(serializers.ModelSerializer):
    actif = serializers.BooleanField(source="is_active")

    class Meta:
        model = Utilisateur
        fields = [
            "id",
            "nom",
            "identifiant",
            "role",
            "actif",
            "mot_de_passe_provisoire",
            "last_login",
        ]


class EmployeSaisieSerializer(serializers.Serializer):
    nom = serializers.CharField(max_length=120)
    identifiant = serializers.CharField(max_length=120)
    role = serializers.ChoiceField(choices=Role.choices)

    def validate_identifiant(self, valeur):
        valeur = normaliser_identifiant(valeur)
        # Un compte créé par commande peut porter un simple nom : on ne le bloque pas.
        if self.instance and self.instance.identifiant == valeur:
            return valeur
        if "@" in valeur:
            try:
                validate_email(valeur)
            except ErreurDjango as erreur:
                raise serializers.ValidationError("Cet e-mail n'est pas valable.") from erreur
        elif not re.fullmatch(r"\+?[0-9]{8,15}", valeur):
            raise serializers.ValidationError(
                "Il faut un numéro de téléphone d'au moins 8 chiffres, ou un e-mail."
            )
        return valeur


class ActivationSerializer(serializers.Serializer):
    actif = serializers.BooleanField()


class EmployeEtMotDePasseSerializer(serializers.Serializer):
    """Seul moment où le mot de passe provisoire est lisible : il n'est gardé nulle part."""

    employe = EmployeSerializer()
    mot_de_passe = serializers.CharField()
