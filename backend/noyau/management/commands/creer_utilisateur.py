import getpass
import os
from uuid import UUID

from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError

from noyau.contexte import ouvrir_contexte
from noyau.identite.models import Utilisateur
from noyau.organisations.models import Organisation
from noyau.registre import Role


class Command(BaseCommand):
    help = "Ajoute un employé à une imprimerie (en attendant l'écran de gestion des utilisateurs)."

    def add_arguments(self, parser):
        parser.add_argument("nom")
        parser.add_argument("--organisation", required=True, type=UUID)
        parser.add_argument("--identifiant", required=True, help="téléphone ou e-mail")
        parser.add_argument("--role", required=True, choices=Role.values)

    def handle(self, *args, **options):
        mot_de_passe = os.environ.get("MOT_DE_PASSE") or getpass.getpass("Mot de passe : ")
        try:
            validate_password(mot_de_passe)
        except ValidationError as erreur:
            raise CommandError(" ".join(erreur.messages)) from erreur
        if Utilisateur.objects.filter(identifiant=options["identifiant"].strip().lower()).exists():
            raise CommandError("Cet identifiant est déjà utilisé.")
        with ouvrir_contexte(options["organisation"]):
            organisation = Organisation.objects.filter(id=options["organisation"]).first()
            if organisation is None:
                raise CommandError("Imprimerie inconnue.")
            Utilisateur.objects.create_user(
                options["identifiant"],
                mot_de_passe,
                nom=options["nom"],
                role=options["role"],
                organisation=organisation,
            )
        self.stdout.write(f"{options['nom']} peut se connecter.")
