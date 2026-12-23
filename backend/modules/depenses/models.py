from django.db import models
from django.db.models import Q

from noyau.modeles import ModeleTrace


class Categorie(models.TextChoices):
    TONER = "toner", "Toner et encre"
    PAPIER = "papier", "Papier et fournitures"
    ENTRETIEN = "entretien", "Entretien et réparation"
    TRANSPORT = "transport", "Transport"
    ENERGIE = "energie", "Électricité et internet"
    LOYER = "loyer", "Loyer"
    SALAIRES = "salaires", "Salaires"
    AUTRE = "autre", "Autre"
    # Pas une dépense de l'imprimerie : l'argent change de poche. Compté et annoncé à part.
    REMISE = "remise", "Argent remis au propriétaire"


class Origine(models.TextChoices):
    """D'où vient l'argent. Les trois premiers codes sont ceux de la caisse."""

    ESPECES = "especes", "Espèces"
    ORANGE_MONEY = "orange_money", "Orange Money"
    MOOV_MONEY = "moov_money", "Moov Money"
    # Payé de la poche du propriétaire, par exemple : la caisse ne bouge pas.
    HORS_CAISSE = "hors_caisse", "Hors caisse"


class Depense(ModeleTrace):
    """De l'argent sorti. Une fois enregistré, il ne se corrige pas : on annule.

    `cree_le` est l'heure de la saisie sur l'appareil, `recue_le` celle de son arrivée ici.
    """

    boutique = models.ForeignKey(
        "organisations.Boutique", on_delete=models.PROTECT, related_name="+"
    )
    categorie = models.CharField(max_length=20, choices=Categorie.choices)
    origine = models.CharField(max_length=20, choices=Origine.choices)
    montant = models.PositiveBigIntegerField("montant en FCFA")
    description = models.CharField(max_length=200, blank=True)
    # Ce qui a causé la dépense, si un autre module l'a notée : « achat » et son identifiant.
    source_type = models.CharField(max_length=100, blank=True)
    source_id = models.UUIDField(null=True)
    recue_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.CheckConstraint(condition=Q(montant__gt=0), name="depense_positive")]
        indexes = [
            models.Index(fields=["organisation", "cree_le"]),
            models.Index(fields=["organisation", "recue_le"]),
        ]

    def __str__(self):
        return f"{self.get_categorie_display()} : {self.montant} FCFA"


class Annulation(ModeleTrace):
    """La contre-opération : la dépense reste, avec qui l'a annulée et pourquoi."""

    depense = models.OneToOneField(Depense, on_delete=models.PROTECT, related_name="annulation")
    motif = models.CharField(max_length=300)
    recue_le = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.motif
