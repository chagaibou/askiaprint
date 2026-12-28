from django.db import models

from noyau.modeles import ModeleIsole, ModeleTrace


class ModePaiement(models.TextChoices):
    ESPECES = "especes", "Espèces"
    ORANGE_MONEY = "orange_money", "Orange Money"
    MOOV_MONEY = "moov_money", "Moov Money"


class Vente(ModeleTrace):
    """Une vente au comptoir, payée tout de suite. Une fois enregistrée, elle ne change plus."""

    boutique = models.ForeignKey(
        "organisations.Boutique", on_delete=models.PROTECT, related_name="+"
    )
    mode_paiement = models.CharField(max_length=20, choices=ModePaiement.choices)
    # Numéro de transaction Mobile Money, saisi à la main en V1.
    reference_externe = models.CharField(max_length=60, blank=True)
    # Ce que le client a payé, TVA comprise s'il y en a une.
    total = models.PositiveBigIntegerField("total en FCFA")
    montant_tva = models.PositiveBigIntegerField("dont TVA, en FCFA", default=0)
    # Le numéro définitif du reçu, donné à la réception : une seule suite par imprimerie.
    numero = models.PositiveIntegerField()
    # Le rang du reçu sur l'appareil (12 donne « T1-000012 »), imprimé avant la réception.
    # Vide pour une vente envoyée par une version de l'application sans reçus.
    numero_appareil = models.PositiveIntegerField(null=True)
    # `cree_le` est l'heure de la vente sur l'appareil, `recue_le` celle de son arrivée ici.
    recue_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [
            models.Index(fields=["organisation", "cree_le"]),
            models.Index(fields=["organisation", "recue_le"]),
        ]
        constraints = [
            models.UniqueConstraint(fields=["organisation", "numero"], name="vente_numero_unique")
        ]

    def __str__(self):
        return f"{self.total} FCFA"

    @property
    def numero_provisoire(self):
        if self.numero_appareil is None:
            return None
        return f"{self.appareil.code}-{self.numero_appareil:06d}"


class Ligne(ModeleIsole):
    """Le nom et le prix sont recopiés : changer un tarif ne change pas les ventes passées."""

    vente = models.ForeignKey(Vente, on_delete=models.PROTECT, related_name="lignes")
    rang = models.PositiveSmallIntegerField()
    prestation = models.ForeignKey(
        "catalogue.Prestation", on_delete=models.PROTECT, related_name="+"
    )
    designation = models.CharField(max_length=120)
    quantite = models.PositiveIntegerField()
    # Le prix payé par le client, tel que l'appareil l'affichait.
    prix_unitaire = models.PositiveIntegerField()
    # Le tarif du serveur à la réception. Différent, il signale un prix changé par le vendeur,
    # ou un tarif modifié pendant que l'appareil était hors ligne.
    prix_catalogue = models.PositiveIntegerField()
    # Le minimum du catalogue ce jour-là, s'il y en a un.
    prix_minimum = models.PositiveIntegerField(null=True)
    # En pourcentage, zéro sans TVA. Les prix et le montant de la ligne sont hors taxe.
    taux_tva = models.PositiveSmallIntegerField(default=0)
    montant = models.PositiveBigIntegerField()

    class Meta:
        ordering = ["rang"]

    def __str__(self):
        return f"{self.quantite} × {self.designation}"


class Annulation(ModeleTrace):
    """La contre-opération d'une vente : la vente reste, avec qui l'a annulée et pourquoi."""

    vente = models.OneToOneField(Vente, on_delete=models.PROTECT, related_name="annulation")
    motif = models.CharField(max_length=300)
    recue_le = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.motif
