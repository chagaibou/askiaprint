"""Modèles de base dont héritent les tables de tous les modules."""

import uuid

from django.conf import settings
from django.db import models
from django.utils import timezone

from .contexte import contexte_actuel


class ObjetsDeLOrganisation(models.Manager):
    """Filtre automatiquement sur l'imprimerie en cours."""

    def get_queryset(self):
        return super().get_queryset().filter(organisation_id=contexte_actuel().organisation_id)


class ModeleIsole(models.Model):
    """Une ligne qui appartient à une imprimerie.

    Sa migration doit aussi appeler `activer_rls` ; un test le vérifie.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    organisation = models.ForeignKey(
        "organisations.Organisation", on_delete=models.PROTECT, related_name="+", editable=False
    )

    objects = ObjetsDeLOrganisation()

    class Meta:
        abstract = True

    def save(self, *args, **kwargs):
        organisation_id = contexte_actuel().organisation_id
        if self.organisation_id is None:
            self.organisation_id = organisation_id
        elif self.organisation_id != organisation_id:
            raise ValueError("Cet objet appartient à une autre imprimerie.")
        super().save(*args, **kwargs)


class ModeleTrace(ModeleIsole):
    """Ajoute qui, quand et depuis quel appareil."""

    cree_le = models.DateTimeField(editable=False)
    cree_par = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="+",
        null=True,
        editable=False,
    )
    appareil = models.ForeignKey(
        "identite.Appareil", on_delete=models.PROTECT, related_name="+", null=True, editable=False
    )

    class Meta:
        abstract = True

    def save(self, *args, **kwargs):
        if self._state.adding:
            contexte = contexte_actuel()
            self.cree_le = self.cree_le or contexte.horodatage or timezone.now()
            self.cree_par = self.cree_par or contexte.utilisateur
            self.appareil_id = self.appareil_id or contexte.appareil_id
        super().save(*args, **kwargs)


class FicheModifiable(ModeleTrace):
    """Une fiche que l'on corrige (client, article), par opposition à une vente."""

    version = models.PositiveIntegerField(default=1, editable=False)
    modifie_le = models.DateTimeField(auto_now=True, db_index=True)

    class Meta:
        abstract = True
