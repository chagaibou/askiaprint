from django.db import models

from noyau.modeles import FicheModifiable


class Client(FicheModifiable):
    """Un client connu : commandes, crédits. Une vente au comptoir n'en a pas besoin."""

    nom = models.CharField(max_length=120)
    telephone = models.CharField("téléphone", max_length=30, blank=True)
    note = models.CharField(max_length=500, blank=True)

    class Meta:
        indexes = [models.Index(fields=["organisation", "nom"])]

    def __str__(self):
        return self.nom
