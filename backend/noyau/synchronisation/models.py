from django.core.serializers.json import DjangoJSONEncoder
from django.db import models

from noyau.modeles import ModeleTrace


class Operation(ModeleTrace):
    """Une écriture demandée par un appareil. Son `id` évite de l'appliquer deux fois."""

    class Statut(models.TextChoices):
        APPLIQUEE = "appliquee", "Appliquée"
        REFUSEE = "refusee", "Refusée"

    type = models.CharField(max_length=100)
    version = models.PositiveSmallIntegerField()
    donnees = models.JSONField(encoder=DjangoJSONEncoder)
    statut = models.CharField(max_length=20, choices=Statut.choices)
    motif = models.TextField(blank=True)
    recue_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [models.Index(fields=["organisation", "-recue_le"])]

    def __str__(self):
        return f"{self.type} ({self.statut})"
