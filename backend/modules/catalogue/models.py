from django.db import models

from noyau.modeles import FicheModifiable


class Prestation(FicheModifiable):
    """Ce que l'imprimerie vend au comptoir, avec son prix : « Photocopie A4 N&B », 25 FCFA."""

    nom = models.CharField(max_length=120)
    prix_unitaire = models.PositiveIntegerField("prix en FCFA")
    # Les favoris passent en premier sur l'écran de vente.
    favori = models.BooleanField(default=False)
    # On n'efface pas une prestation déjà vendue : on la retire de la vente.
    actif = models.BooleanField(default=True)

    def __str__(self):
        return self.nom
