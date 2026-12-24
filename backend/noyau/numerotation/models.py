from django.db import models

from noyau.modeles import ModeleIsole


class Compteur(ModeleIsole):
    """Le dernier numéro donné par l'imprimerie pour un type de document."""

    type = models.CharField(max_length=20)
    dernier = models.PositiveIntegerField(default=0)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["organisation", "type"], name="compteur_type_unique")
        ]

    def __str__(self):
        return f"{self.type} : {self.dernier}"
