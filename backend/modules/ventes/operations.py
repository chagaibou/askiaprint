from modules.catalogue.services import obtenir_prestations
from noyau.contexte import contexte_actuel
from noyau.evenements.services import publier
from noyau.identite.services import a_permission
from noyau.numerotation.services import numero_suivant
from noyau.organisations.services import boutique_existe
from noyau.registre import Resultat
from noyau.synchronisation.services import RefusOperation

from .models import Annulation, Ligne, Vente
from .serializers import VenteSerializer


def calculer_tva(hors_taxe: int, taux: int) -> int:
    """Arrondie au franc le plus proche, comme sur l'appareil (`calculerMontants`)."""
    return (hors_taxe * taux + 50) // 100


def creer(donnees: dict) -> Resultat:
    """Enregistre une vente déjà payée.

    Le client est parti avec ses copies : un tarif changé ou une prestation retirée depuis
    ne justifie pas un refus. On garde le prix payé, et le tarif du serveur à côté. De même
    pour un prix sous le minimum : l'écran du vendeur le bloque, et si un appareil avait un
    ancien minimum, la vente est enregistrée et signalée au propriétaire.
    """
    if Vente.objects.filter(id=donnees["id"]).exists():
        raise RefusOperation("Cette vente existe déjà.")
    if not boutique_existe(donnees["boutique_id"]):
        raise RefusOperation("Cette boutique n'existe pas.")
    prestations = obtenir_prestations(ligne["prestation_id"] for ligne in donnees["lignes"])
    if any(ligne["prestation_id"] not in prestations for ligne in donnees["lignes"]):
        raise RefusOperation("Une prestation de cette vente n'existe pas dans le catalogue.")

    hors_taxe = sum(ligne["quantite"] * ligne["prix_unitaire"] for ligne in donnees["lignes"])
    taux_tva = donnees["taux_tva"]
    montant_tva = calculer_tva(hors_taxe, taux_tva)
    vente = Vente.objects.create(
        id=donnees["id"],
        boutique_id=donnees["boutique_id"],
        mode_paiement=donnees["mode_paiement"],
        reference_externe=donnees["reference_externe"],
        total=hors_taxe + montant_tva,
        montant_tva=montant_tva,
        numero=numero_suivant("recu"),
        numero_appareil=donnees["numero_appareil"],
    )
    for rang, ligne in enumerate(donnees["lignes"], start=1):
        prestation = prestations[ligne["prestation_id"]]
        Ligne.objects.create(
            vente=vente,
            rang=rang,
            prestation_id=ligne["prestation_id"],
            designation=prestation["nom"],
            quantite=ligne["quantite"],
            prix_unitaire=ligne["prix_unitaire"],
            prix_catalogue=prestation["prix_unitaire"],
            prix_minimum=prestation["prix_minimum"],
            taux_tva=taux_tva,
            montant=ligne["quantite"] * ligne["prix_unitaire"],
        )
    apres = VenteSerializer(vente).data
    publier("vente.validee", apres)
    return Resultat("vente", vente.id, None, apres)


def annuler(donnees: dict) -> Resultat:
    # Le verrou empêche deux appareils d'annuler la même vente en même temps.
    vente = Vente.objects.select_for_update().filter(id=donnees["id"]).first()
    if vente is None:
        raise RefusOperation("Cette vente n'existe pas.")
    personne = contexte_actuel().utilisateur
    if vente.cree_par_id != personne.id and not a_permission(personne, "ventes.annuler_toutes"):
        raise RefusOperation(
            "Tu peux annuler seulement tes propres ventes. Demande au gérant ou au propriétaire."
        )
    if Annulation.objects.filter(vente=vente).exists():
        raise RefusOperation("Cette vente est déjà annulée.")
    avant = VenteSerializer(vente).data
    Annulation.objects.create(vente=vente, motif=donnees["motif"])
    apres = VenteSerializer(vente).data
    publier("vente.annulee", apres)
    return Resultat("vente", vente.id, avant, apres)
