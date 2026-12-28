"""Les comptes d'une imprimerie. On ne supprime jamais un compte : ses ventes portent son nom.

La table des utilisateurs n'est pas isolée par PostgreSQL : tout passe par `_comptes`, qui
filtre sur l'imprimerie en cours.
"""

import secrets
from uuid import UUID

from django.db import IntegrityError, transaction
from rest_framework.exceptions import ValidationError

from noyau.audit import services as audit
from noyau.contexte import contexte_actuel
from noyau.registre import Role

from .models import Utilisateur
from .services import identifiant_pris

# Sans 0, 1, i, l ni o : le mot de passe se dicte ou se recopie sans erreur.
ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"


def _comptes():
    return Utilisateur.objects.filter(organisation_id=contexte_actuel().organisation_id)


def lister_employes():
    return _comptes().order_by("-is_active", "nom", "id")


def trouver_employe(employe_id: UUID) -> Utilisateur | None:
    # Le verrou garde des « avant » justes dans le journal si deux personnes modifient ensemble.
    return _comptes().select_for_update(no_key=True).filter(id=employe_id).first()


def _nouveau_mot_de_passe() -> str:
    lettres = "".join(secrets.choice(ALPHABET) for _ in range(8))
    return f"{lettres[:4]}-{lettres[4:]}"


def _enregistrer(employe: Utilisateur) -> None:
    pris = ValidationError({"identifiant": ["Un compte utilise déjà ce téléphone ou cet e-mail."]})
    if employe._state.adding and identifiant_pris(employe.identifiant):
        raise pris
    try:
        with transaction.atomic():
            employe.save()
    except IntegrityError as erreur:
        raise pris from erreur


def _refuser_sur_soi(employe: Utilisateur, message: str) -> None:
    """Sans cette règle, une imprimerie pourrait se retrouver sans propriétaire."""
    if employe.id == contexte_actuel().utilisateur.id:
        raise ValidationError({"non_field_errors": [message]})


def _journaliser(action: str, employe: Utilisateur, avant=None, apres=None) -> None:
    # `employe` dit toujours de qui on parle, même quand seul le rôle a changé.
    apres = {"employe": employe.nom, **(apres or {})}
    audit.enregistrer(action, "utilisateur", employe.id, avant, apres)


def _fiche(employe: Utilisateur) -> dict:
    return {"nom": employe.nom, "identifiant": employe.identifiant, "role": employe.role}


def creer_employe(nom: str, identifiant: str, role: Role) -> tuple[Utilisateur, str]:
    mot_de_passe = _nouveau_mot_de_passe()
    employe = Utilisateur(
        organisation_id=contexte_actuel().organisation_id,
        nom=nom,
        identifiant=identifiant,
        role=role,
        mot_de_passe_provisoire=True,
    )
    employe.set_password(mot_de_passe)
    _enregistrer(employe)
    _journaliser(
        "employe.creer", employe, apres={"identifiant": employe.identifiant, "role": employe.role}
    )
    return employe, mot_de_passe


def modifier_employe(employe: Utilisateur, nom: str, identifiant: str, role: Role) -> None:
    if role != employe.role:
        _refuser_sur_soi(employe, "Vous ne pouvez pas changer votre propre rôle.")
    avant = _fiche(employe)
    employe.nom, employe.identifiant, employe.role = nom, identifiant, role
    if _fiche(employe) == avant:
        return
    _enregistrer(employe)
    _journaliser("employe.modifier", employe, avant, _fiche(employe))


def activer_employe(employe: Utilisateur, actif: bool) -> None:
    """Désactivé, le compte est déconnecté de tous ses appareils à leur prochain échange."""
    if employe.is_active == actif:
        return
    _refuser_sur_soi(employe, "Vous ne pouvez pas désactiver votre propre compte.")
    employe.is_active = actif
    employe.save(update_fields=["is_active"])
    _journaliser("employe.reactiver" if actif else "employe.desactiver", employe)


def donner_mot_de_passe(employe: Utilisateur) -> str:
    _refuser_sur_soi(employe, "Changez votre mot de passe dans « Mon compte ».")
    mot_de_passe = _nouveau_mot_de_passe()
    employe.set_password(mot_de_passe)
    employe.mot_de_passe_provisoire = True
    employe.save(update_fields=["password", "mot_de_passe_provisoire"])
    _journaliser("employe.mot_de_passe", employe)
    return mot_de_passe


def changer_mot_de_passe(personne: Utilisateur, mot_de_passe: str) -> None:
    personne.set_password(mot_de_passe)
    personne.mot_de_passe_provisoire = False
    personne.save(update_fields=["password", "mot_de_passe_provisoire"])
    audit.enregistrer("mot_de_passe.changer", "utilisateur", personne.id)
