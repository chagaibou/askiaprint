import uuid

from django.contrib.auth.models import AbstractBaseUser, BaseUserManager
from django.db import models

from noyau.modeles import ModeleIsole
from noyau.registre import Role


class GestionnaireUtilisateurs(BaseUserManager):
    def create_user(self, identifiant, password, **champs):
        utilisateur = self.model(identifiant=identifiant.strip().lower(), **champs)
        utilisateur.set_password(password)
        utilisateur.save()
        return utilisateur


class Utilisateur(AbstractBaseUser):
    """Une personne qui se connecte.

    Seule table d'imprimerie sans isolation PostgreSQL : à la connexion, on cherche la
    personne avant de savoir pour quelle imprimerie elle travaille. Ne jamais la lister
    sans filtrer sur l'organisation.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    organisation = models.ForeignKey(
        "organisations.Organisation", on_delete=models.PROTECT, related_name="+"
    )
    identifiant = models.CharField("téléphone ou e-mail", max_length=120, unique=True)
    nom = models.CharField(max_length=120)
    role = models.CharField(max_length=20, choices=Role.choices)
    is_active = models.BooleanField("actif", default=True)
    cree_le = models.DateTimeField(auto_now_add=True)

    objects = GestionnaireUtilisateurs()

    USERNAME_FIELD = "identifiant"
    REQUIRED_FIELDS = ["nom", "role"]

    def __str__(self):
        return self.nom


class Appareil(ModeleIsole):
    """Un téléphone, une tablette ou un PC. Son identifiant est créé sur l'appareil."""

    # Sert au numéro provisoire des reçus hors ligne : T2-000123.
    numero = models.PositiveIntegerField()
    nom = models.CharField(max_length=120)
    cree_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["organisation", "numero"], name="appareil_numero_unique"
            )
        ]

    def __str__(self):
        return self.code

    @property
    def code(self):
        return f"T{self.numero}"
