import getpass
import os
import uuid

from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError

from noyau.contexte import ouvrir_contexte
from noyau.identite.models import Utilisateur
from noyau.identite.services import identifiant_pris
from noyau.organisations.models import Boutique, Organisation
from noyau.organisations.services import activer_module
from noyau.registre import Role, registre


def creer_imprimerie(nom, identifiant, nom_proprietaire, mot_de_passe) -> Organisation:
    """Crée l'imprimerie, sa boutique, ses modules V1 et le compte du propriétaire."""
    organisation_id = uuid.uuid4()
    with ouvrir_contexte(organisation_id):
        organisation = Organisation.objects.create(id=organisation_id, nom=nom)
        Boutique.objects.create(nom="Boutique principale")
        for module in registre.modules():
            if module.niveau == 1:
                activer_module(module.code)
        Utilisateur.objects.create_user(
            identifiant,
            mot_de_passe,
            nom=nom_proprietaire,
            role=Role.PROPRIETAIRE,
            organisation=organisation,
        )
    return organisation


class Command(BaseCommand):
    help = "Crée une imprimerie et le compte de son propriétaire."

    def add_arguments(self, parser):
        parser.add_argument("nom")
        parser.add_argument("--identifiant", required=True, help="téléphone ou e-mail")
        parser.add_argument("--proprietaire", required=True, help="nom du propriétaire")

    def handle(self, *args, **options):
        # Jamais en argument : il resterait dans l'historique du terminal.
        mot_de_passe = os.environ.get("MOT_DE_PASSE") or getpass.getpass("Mot de passe : ")
        try:
            validate_password(mot_de_passe)
        except ValidationError as erreur:
            raise CommandError(" ".join(erreur.messages)) from erreur
        if identifiant_pris(options["identifiant"]):
            raise CommandError("Cet identifiant est déjà utilisé.")
        organisation = creer_imprimerie(
            options["nom"], options["identifiant"], options["proprietaire"], mot_de_passe
        )
        self.stdout.write(f"Imprimerie « {organisation.nom} » créée : {organisation.id}")
