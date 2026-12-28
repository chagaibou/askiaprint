import uuid

from django.db import models

from noyau.modeles import ModeleIsole


class Organisation(models.Model):
    """Une imprimerie cliente."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    nom = models.CharField(max_length=120)
    # Imprimés sur les reçus, s'ils sont remplis.
    adresse = models.CharField(max_length=200, blank=True)
    telephone = models.CharField(max_length=60, blank=True)
    cree_le = models.DateTimeField(auto_now_add=True)
    version = models.PositiveIntegerField(default=1, editable=False)
    modifie_le = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.nom


class Boutique(ModeleIsole):
    """Un point de vente. Une seule par imprimerie en V1 ; le multi-boutiques viendra en V3."""

    nom = models.CharField(max_length=120)
    cree_le = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.nom


class ModuleActif(ModeleIsole):
    """Un module allumé pour une imprimerie."""

    code = models.CharField(max_length=50)
    active_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["organisation", "code"], name="module_actif_unique")
        ]

    def __str__(self):
        return self.code
