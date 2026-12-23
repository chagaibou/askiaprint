"""Moteur de synchronisation. Il ne connaît aucun type d'opération : il interroge le registre."""

import logging
from datetime import timedelta

from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from noyau.audit import services as audit
from noyau.contexte import ouvrir_contexte
from noyau.identite.models import Appareil
from noyau.identite.services import permissions_de
from noyau.organisations.services import modules_actifs
from noyau.registre import Resultat, registre

from .models import Operation

journal = logging.getLogger(__name__)

# Une transaction peut se terminer juste après une lecture tout en portant une date
# antérieure. On relit donc un peu en arrière ; recevoir deux fois une fiche est sans effet.
MARGE_REFERENCES = timedelta(seconds=60)


class RefusOperation(Exception):
    """Refus métier, avec un motif que le caissier peut comprendre."""


def _motif(erreur: ValidationError) -> str:
    def textes(detail, champ=""):
        if isinstance(detail, dict):
            for cle, valeur in detail.items():
                yield from textes(valeur, "" if cle == "non_field_errors" else str(cle))
        elif isinstance(detail, list):
            for valeur in detail:
                yield from textes(valeur, champ)
        else:
            yield f"{champ} : {detail}" if champ else str(detail)

    return " ".join(textes(erreur.detail))


def _executer(utilisateur, operation: dict) -> Resultat:
    trouve = registre.operation(operation["type"], operation["version"])
    if trouve is None:
        raise RefusOperation("Cette action n'est pas connue du serveur.")
    module, type_operation = trouve
    if module.code not in {m.code for m in modules_actifs()}:
        raise RefusOperation(f"Le module {module.nom} n'est pas activé.")
    if type_operation.permission not in permissions_de(utilisateur):
        raise RefusOperation("Votre rôle ne permet pas cette action.")
    saisie = type_operation.serializer(data=operation["donnees"])
    saisie.is_valid(raise_exception=True)
    resultat = type_operation.appliquer(saisie.validated_data)
    audit.enregistrer(
        operation["type"],
        resultat.objet_type,
        resultat.objet_id,
        resultat.avant,
        resultat.apres,
    )
    return resultat


def appliquer(utilisateur, appareil_id, operation: dict) -> Operation:
    """Applique une opération une seule fois, dans sa propre transaction."""
    # Une horloge d'appareil en avance ne doit pas dater une opération dans le futur.
    horodatage = min(operation["cree_le"], timezone.now())
    with ouvrir_contexte(
        utilisateur.organisation_id,
        utilisateur=utilisateur,
        appareil_id=appareil_id,
        operation_id=operation["id"],
        horodatage=horodatage,
    ):
        # Le verrou fait passer les envois d'un même appareil l'un après l'autre.
        Appareil.objects.select_for_update().get(id=appareil_id)
        deja = Operation.objects.filter(id=operation["id"]).first()
        if deja is not None:
            return deja

        statut, motif = Operation.Statut.APPLIQUEE, ""
        try:
            with transaction.atomic():
                _executer(utilisateur, operation)
        except RefusOperation as refus:
            statut, motif = Operation.Statut.REFUSEE, str(refus)
        except ValidationError as erreur:
            statut, motif = Operation.Statut.REFUSEE, _motif(erreur)
        return Operation.objects.create(
            id=operation["id"],
            type=operation["type"],
            version=operation["version"],
            donnees=operation["donnees"],
            statut=statut,
            motif=motif,
        )


def appliquer_lot(utilisateur, appareil_id, operations: list[dict]) -> list[dict]:
    """Applique les opérations dans l'ordre de l'appareil.

    Après une panne imprévue, on s'arrête : l'appareil garde la suite et réessaiera, sans
    que les opérations suivantes passent devant.
    """
    resultats = []
    for operation in operations:
        try:
            enregistree = appliquer(utilisateur, appareil_id, operation)
        except Exception:
            journal.exception("Échec de l'opération %s (%s)", operation["id"], operation["type"])
            break
        resultats.append(
            {"id": enregistree.id, "statut": enregistree.statut, "motif": enregistree.motif}
        )
    return resultats


def lire_references(utilisateur, depuis) -> dict:
    """Les fiches utiles hors ligne, modifiées depuis la dernière synchronisation."""
    curseur = timezone.now() - MARGE_REFERENCES
    permissions = permissions_de(utilisateur)
    return {
        "curseur": curseur,
        "jeux": {
            reference.code: list(reference.lire(depuis))
            for module in modules_actifs()
            for reference in module.references
            if reference.permission in permissions
        },
    }
