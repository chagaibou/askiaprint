from uuid import UUID

from django.core.management.base import BaseCommand, CommandError

from noyau.contexte import ouvrir_contexte
from noyau.evenements.services import rejouer
from noyau.organisations.models import Organisation
from noyau.organisations.services import activer_module
from noyau.registre import registre


class Command(BaseCommand):
    help = "Allume un module pour une imprimerie et lui fait relire l'historique."

    def add_arguments(self, parser):
        parser.add_argument("module")
        parser.add_argument("--organisation", required=True, type=UUID)

    def handle(self, *args, **options):
        module = registre.module(options["module"])
        if module is None:
            raise CommandError(f"Le module « {options['module']} » n'existe pas.")
        with ouvrir_contexte(options["organisation"]):
            if not Organisation.objects.filter(id=options["organisation"]).exists():
                raise CommandError("Imprimerie inconnue.")
            activer_module(module.code)
            total = sum(rejouer(abonne.code) for abonne in module.abonnes)
        self.stdout.write(f"{module.nom} activé, {total} événement(s) passé(s) repris.")
