from django.db import models
from django.db.models import Q

from noyau.modeles import FicheModifiable, ModeleIsole, ModeleTrace


class Famille(models.TextChoices):
    PAPIER = "papier", "Papier"
    RELIURE = "reliure", "Reliure"
    ENCRE = "encre", "Toner et encre"
    FOURNITURE = "fourniture", "Colles et accessoires"


class Unite(models.TextChoices):
    """Ce que l'on consomme un par un. Toutes les quantités du module sont dans cette unité."""

    FEUILLE = "feuille", "Feuille"
    PIECE = "piece", "Pièce"
    TUBE = "tube", "Tube"
    POT = "pot", "Pot"
    FLACON = "flacon", "Flacon"
    ROULEAU = "rouleau", "Rouleau"
    CARTOUCHE = "cartouche", "Cartouche"


class Conditionnement(models.TextChoices):
    """Ce que l'on achète d'un coup."""

    RAME = "rame", "Rame"
    PAQUET = "paquet", "Paquet"
    BOITE = "boite", "Boîte"
    CARTON = "carton", "Carton"
    A_L_UNITE = "unite", "À l'unité"


class Article(FicheModifiable):
    """Ce que l'on stocke : papier, plastique de reliure, anneau, colle, toner.

    Le module est né avec le papier seul. Les champs « feuille » gardent leur nom, déjà connu
    des appareils : pour une colle, lire « unité ».
    """

    nom = models.CharField(max_length=120)
    famille = models.CharField(max_length=20, choices=Famille.choices, default=Famille.PAPIER)
    unite = models.CharField(max_length=20, choices=Unite.choices, default=Unite.FEUILLE)
    conditionnement = models.CharField(
        max_length=20, choices=Conditionnement.choices, default=Conditionnement.RAME
    )
    # Combien d'unités dans un conditionnement : 500 feuilles par rame, 100 anneaux par boîte.
    feuilles_par_rame = models.PositiveIntegerField(default=500)
    # En unités. À ce niveau ou en dessous, l'article est signalé « Bientôt fini ».
    seuil = models.PositiveIntegerField(null=True, blank=True)
    # On n'efface pas un article qui a servi : on le range.
    actif = models.BooleanField(default=True)

    def __str__(self):
        return self.nom


class Composition(FicheModifiable):
    """Ce que consomme une prestation. Son identifiant est celui de la prestation.

    Sans aucune ligne, elle dit : « cette prestation n'utilise rien du stock ».
    """

    prestation = models.OneToOneField(
        "catalogue.Prestation", on_delete=models.PROTECT, related_name="+"
    )

    def __str__(self):
        return str(self.prestation_id)


class LigneComposition(ModeleIsole):
    """« `feuilles` unités pour `pour` prestations » : 1 feuille pour 2 en recto verso."""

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
    PERTE = "perte", "Perte"
    USAGE_INTERNE = "usage_interne", "Usage interne"
    COMPTAGE = "comptage", "Comptage"


class Saisie(ModeleTrace):
    """Ce qu'une personne note sur le stock. On ne la corrige pas : on l'annule."""

    boutique = models.ForeignKey(
        "organisations.Boutique", on_delete=models.PROTECT, related_name="+"
    )
    article = models.ForeignKey(Article, on_delete=models.PROTECT, related_name="+")
    nature = models.CharField(max_length=20, choices=Nature.choices)
    # Entrée, sortie, ou unités présentes pour un comptage. Le signe vient de la nature.
    quantite = models.PositiveIntegerField("quantité en unités")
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
        return f"{self.get_nature_display()} : {self.quantite}"


class Annulation(ModeleTrace):
    """La contre-opération : la saisie reste, avec qui l'a annulée et pourquoi."""

    saisie = models.OneToOneField(Saisie, on_delete=models.PROTECT, related_name="annulation")
    motif = models.CharField(max_length=300)
    recue_le = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.motif


class Mouvement(ModeleTrace):
    """Du stock entré (positif) ou sorti (négatif), avec ce qui l'a causé.

    `cree_le` est le moment où le stock a bougé. Une annulation reprend l'heure de ce
    qu'elle annule : l'erreur n'a jamais existé, même pour un comptage fait entre les deux.
    """

    boutique = models.ForeignKey(
        "organisations.Boutique", on_delete=models.PROTECT, related_name="+"
    )
    article = models.ForeignKey(Article, on_delete=models.PROTECT, related_name="+")
    quantite = models.BigIntegerField("quantité signée, en unités")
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
        return f"{self.quantite} ({self.source_type})"
