from django.db import models
from django.db.models import Q

from noyau.modeles import ModeleIsole, ModeleTrace


class Moyen(models.TextChoices):
    """Là où se trouve l'argent. Mêmes codes que les modes de paiement des ventes."""

    ESPECES = "especes", "Espèces"
    ORANGE_MONEY = "orange_money", "Orange Money"
    MOOV_MONEY = "moov_money", "Moov Money"


class Session(ModeleTrace):
    """Une journée de caisse, de l'ouverture à la clôture. `cree_le` est l'heure d'ouverture."""

    boutique = models.ForeignKey(
        "organisations.Boutique", on_delete=models.PROTECT, related_name="+"
    )
    fond = models.PositiveBigIntegerField("espèces comptées à l'ouverture, en FCFA")
    recue_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [models.Index(fields=["organisation", "boutique", "cree_le"])]

    def __str__(self):
        return f"Caisse du {self.cree_le:%d/%m/%Y}"


class Cloture(ModeleTrace):
    """La fin d'une session. `cree_le` est l'heure de clôture sur l'appareil."""

    session = models.OneToOneField(Session, on_delete=models.PROTECT, related_name="cloture")
    recue_le = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"Clôture du {self.cree_le:%d/%m/%Y}"


class Comptage(ModeleIsole):
    """L'argent réellement compté à la clôture, pour un moyen de paiement."""

    cloture = models.ForeignKey(Cloture, on_delete=models.PROTECT, related_name="comptages")
    moyen = models.CharField(max_length=20, choices=Moyen.choices)
    montant = models.PositiveBigIntegerField()

    class Meta:
        constraints = [models.UniqueConstraint(fields=["cloture", "moyen"], name="comptage_unique")]

    def __str__(self):
        return f"{self.moyen} : {self.montant} FCFA"


class Explication(ModeleTrace):
    """Pourquoi la caisse n'était pas juste. On peut en ajouter, jamais en retirer."""

    session = models.ForeignKey(Session, on_delete=models.PROTECT, related_name="explications")
    motif = models.CharField(max_length=300)
    recue_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["cree_le", "id"]

    def __str__(self):
        return self.motif


class Mouvement(ModeleTrace):
    """De l'argent entré (positif) ou sorti (négatif), copié d'un événement.

    Il ne cite pas de session : c'est son heure, `cree_le`, qui dit à laquelle il appartient.
    Une vente faite hors ligne trouve ainsi la bonne caisse, même si elle arrive avant
    l'ouverture ou après la clôture.
    """

    boutique = models.ForeignKey(
        "organisations.Boutique", on_delete=models.PROTECT, related_name="+"
    )
    moyen = models.CharField(max_length=20, choices=Moyen.choices)
    montant = models.BigIntegerField("montant signé, en FCFA")
    # Ce qui a causé le mouvement : l'événement et l'objet concerné.
    source_type = models.CharField(max_length=100)
    source_id = models.UUIDField()
    recu_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["organisation", "source_type", "source_id"], name="mouvement_unique"
            ),
            models.CheckConstraint(condition=~Q(montant=0), name="mouvement_non_nul"),
        ]
        indexes = [
            models.Index(fields=["organisation", "boutique", "cree_le"]),
            models.Index(fields=["organisation", "recu_le"]),
        ]

    def __str__(self):
        return f"{self.montant} FCFA ({self.source_type})"
