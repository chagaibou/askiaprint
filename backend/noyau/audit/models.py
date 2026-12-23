from django.conf import settings
from django.db import models

from noyau.modeles import ModeleIsole


class EntreeAudit(ModeleIsole):
    """Une ligne du journal : qui a fait quoi, quand, depuis où. Jamais modifiable."""

    acteur = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="+", null=True
    )
    # Le nom du jour est conservé même si la personne est renommée plus tard.
    acteur_nom = models.CharField(max_length=120)
    action = models.CharField(max_length=100)
    objet_type = models.CharField(max_length=50)
    objet_id = models.UUIDField()
    avant = models.JSONField(null=True)
    apres = models.JSONField(null=True)
    appareil = models.ForeignKey(
        "identite.Appareil", on_delete=models.PROTECT, related_name="+", null=True
    )
    operation_id = models.UUIDField(null=True)
    survenu_le = models.DateTimeField()
    enregistre_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [
            models.Index(fields=["organisation", "-enregistre_le"]),
            models.Index(fields=["organisation", "objet_type", "objet_id"]),
        ]

    def __str__(self):
        return f"{self.action} par {self.acteur_nom}"
