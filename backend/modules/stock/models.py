from django.db import models
from django.db.models import Q

from noyau.modeles import FicheModifiable, ModeleIsole, ModeleTrace


class Article(FicheModifiable):
    """Un papier que l'on stocke. Toutes les quantités du module sont en feuilles."""

    nom = models.CharField(max_length=120)
    # On achète et on compte en rames, on consomme en feuilles.
    feuilles_par_rame = models.PositiveIntegerField(default=500)
    # En feuilles. À ce niveau ou en dessous, le papier est signalé « Bientôt fini ».
    seuil = models.PositiveIntegerField(null=True, blank=True)
    # On n'efface pas un papier qui a servi : on le range.
    actif = models.BooleanField(default=True)

    def __str__(self):
        return self.nom


class Composition(FicheModifiable):
    """Le papier que consomme une prestation. Son identifiant est celui de la prestation.

    Sans aucune ligne, elle dit : « cette prestation n'utilise pas de papier ».
    """

    prestation = models.OneToOneField(
        "catalogue.Prestation", on_delete=models.PROTECT, related_name="+"
    )

    def __str__(self):
        return str(self.prestation_id)


class LigneComposition(ModeleIsole):
    """« `feuilles` feuilles pour `pour` prestations » : 1 pour 2 en recto verso."""

    composition = models.ForeignKey(Composition, on_delete=models.CASCADE, related_name="lignes")
    article = models.ForeignKey(Article, on_delete=models.PROTECT, related_name="+")
    feuilles = models.PositiveIntegerField()
    pour = models.PositiveIntegerField(default=1)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["composition", "article"], name="composition_article_unique"
            ),
            models.CheckConstraint(condition=Q(feuilles__gt=0, pour__gt=0), name="ligne_positive"),
        ]

    def __str__(self):
        return f"{self.feuilles} pour {self.pour}"


class Nature(models.TextChoices):
    ACHAT = "achat", "Achat"
    PERTE = "perte", "Papier gâché"
    USAGE_INTERNE = "usage_interne", "Usage interne"
    COMPTAGE = "comptage", "Comptage"


class Saisie(ModeleTrace):
    """Ce qu'une personne note sur le stock. On ne la corrige pas : on l'annule."""

    boutique = models.ForeignKey(
        "organisations.Boutique", on_delete=models.PROTECT, related_name="+"
    )
    article = models.ForeignKey(Article, on_delete=models.PROTECT, related_name="+")
    nature = models.CharField(max_length=20, choices=Nature.choices)
    # Entrée, sortie, ou feuilles présentes pour un comptage. Le signe vient de la nature.
    quantite = models.PositiveIntegerField("quantité en feuilles")
    motif = models.CharField(max_length=300, blank=True)
    # Pour un achat seulement.
    montant = models.PositiveBigIntegerField("montant en FCFA", null=True)
    fournisseur = models.CharField(max_length=120, blank=True)
    # D'où vient l'argent, recopié de la dépense. Vide : l'achat n'en a pas créé.
    origine = models.CharField(max_length=20, blank=True)
    depense = models.OneToOneField(
        "depenses.Depense", on_delete=models.PROTECT, related_name="+", null=True
    )
    recue_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.CheckConstraint(
                condition=Q(quantite__gt=0) | Q(nature=Nature.COMPTAGE), name="saisie_positive"
            ),
            models.CheckConstraint(
                condition=Q(nature=Nature.ACHAT, montant__gt=0)
                | (~Q(nature=Nature.ACHAT) & Q(montant__isnull=True)),
                name="saisie_montant_d_achat",
            ),
        ]
        indexes = [
            models.Index(fields=["organisation", "article", "cree_le"]),
            models.Index(fields=["organisation", "recue_le"]),
        ]

    def __str__(self):
        return f"{self.get_nature_display()} : {self.quantite} feuilles"


class Annulation(ModeleTrace):
    """La contre-opération : la saisie reste, avec qui l'a annulée et pourquoi."""

    saisie = models.OneToOneField(Saisie, on_delete=models.PROTECT, related_name="annulation")
    motif = models.CharField(max_length=300)
    recue_le = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.motif


class Mouvement(ModeleTrace):
    """Du papier entré (positif) ou sorti (négatif), avec ce qui l'a causé.

    `cree_le` est le moment où le papier a bougé. Une annulation reprend l'heure de ce
    qu'elle annule : l'erreur n'a jamais existé, même pour un comptage fait entre les deux.
    """

    boutique = models.ForeignKey(
        "organisations.Boutique", on_delete=models.PROTECT, related_name="+"
    )
    article = models.ForeignKey(Article, on_delete=models.PROTECT, related_name="+")
    quantite = models.BigIntegerField("quantité signée, en feuilles")
    source_type = models.CharField(max_length=100)
    source_id = models.UUIDField()
    recu_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["organisation", "source_type", "source_id", "article"],
                name="mouvement_stock_unique",
            ),
            models.CheckConstraint(condition=~Q(quantite=0), name="mouvement_stock_non_nul"),
        ]
        indexes = [
            models.Index(fields=["organisation", "article", "boutique", "cree_le"]),
            models.Index(fields=["organisation", "recu_le"]),
        ]

    def __str__(self):
        return f"{self.quantite} feuilles ({self.source_type})"
