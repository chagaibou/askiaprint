from django.core.management.base import BaseCommand, CommandError
from django.db import connection


class Command(BaseCommand):
    help = "Refuse de démarrer si l'isolation des imprimeries ne s'applique pas à cette connexion."

    def handle(self, *args, **options):
        with connection.cursor() as curseur:
            curseur.execute("SELECT row_security_active('organisations_organisation')")
            if not curseur.fetchone()[0]:
                raise CommandError(
                    "Cette connexion contourne l'isolation des imprimeries. "
                    "Utiliser le rôle askiaprint_app dans DATABASE_URL."
                )
        self.stdout.write("Isolation active.")
