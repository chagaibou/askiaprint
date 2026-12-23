from django.core.serializers.json import DjangoJSONEncoder
from django.db import models

from noyau.modeles import ModeleIsole, ModeleTrace


class Evenement(ModeleTrace):
    """Un fait accompli, écrit dans la même transaction que l'opération qui l'a causé."""

    type = models.CharField(max_length=100)
    version = models.PositiveSmallIntegerField()
    donnees = models.JSONField(encoder=DjangoJSONEncoder)
    publie_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [models.Index(fields=["organisation", "type", "publie_le"])]

    def __str__(self):
        return f"{self.type} v{self.version}"


class TraitementEvenement(ModeleIsole):
    """Retient quel abonné a déjà traité quel événement, pour ne jamais le faire deux fois."""

    evenement = models.ForeignKey(Evenement, on_delete=models.PROTECT, related_name="+")
    abonne = models.CharField(max_length=100)
    traite_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["evenement", "abonne"], name="traitement_unique")
        ]

    def __str__(self):
        return f"{self.abonne} : {self.evenement_id}"
