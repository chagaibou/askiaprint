from uuid import UUID

from django.db.models import Max

from noyau.contexte import contexte_actuel
from noyau.organisations.models import Organisation
from noyau.organisations.services import modules_actifs

from .models import Appareil, Utilisateur, normaliser_identifiant


def permissions_de(utilisateur) -> set[str]:
    return {
        permission.code
        for module in modules_actifs()
        for permission in module.permissions
        if utilisateur.role in permission.roles
    }


def a_permission(utilisateur, code: str) -> bool:
    return code in permissions_de(utilisateur)


def identifiant_pris(identifiant: str) -> bool:
    """Un téléphone ou un e-mail ne sert qu'à un compte, toutes imprimeries confondues."""
    return Utilisateur.objects.filter(identifiant=normaliser_identifiant(identifiant)).exists()


def enregistrer_appareil(appareil_id: UUID, nom: str) -> Appareil:
    """Attribue T1, T2, T3... Rappeler avec le même identifiant ne crée rien de plus."""
    # Le verrou évite que deux appareils prennent le même numéro.
    Organisation.objects.select_for_update().get(id=contexte_actuel().organisation_id)
    appareil = Appareil.objects.filter(id=appareil_id).first()
    if appareil is None:
        dernier = Appareil.objects.aggregate(n=Max("numero"))["n"] or 0
        appareil = Appareil.objects.create(id=appareil_id, numero=dernier + 1, nom=nom)
    return appareil
