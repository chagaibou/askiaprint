"""À lancer avec le propriétaire de la base, après chaque « migrate »."""

import environ
from django.core.management.base import BaseCommand, CommandError
from django.db import connection, transaction
from psycopg import sql

from noyau.securite import ROLE_APPLICATION


def accorder_les_droits(curseur) -> None:
    role = sql.Identifier(ROLE_APPLICATION)
    for requete in (
        "GRANT USAGE ON SCHEMA public TO {}",
        "GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO {}",
        "GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO {}",
    ):
        curseur.execute(sql.SQL(requete).format(role))


class Command(BaseCommand):
    help = "Crée le rôle restreint de l'application et lui donne accès aux tables."

    def handle(self, *args, **options):
        mot_de_passe = environ.Env()("MOT_DE_PASSE_APP", default="")
        if not mot_de_passe:
            raise CommandError("Définir MOT_DE_PASSE_APP.")
        role = sql.Identifier(ROLE_APPLICATION)
        with transaction.atomic(), connection.cursor() as curseur:
            curseur.execute("SELECT 1 FROM pg_roles WHERE rolname = %s", [ROLE_APPLICATION])
            verbe = "ALTER" if curseur.fetchone() else "CREATE"
            curseur.execute(
                sql.SQL(
                    "{} ROLE {} LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE PASSWORD {}"
                ).format(sql.SQL(verbe), role, sql.Literal(mot_de_passe))
            )
            accorder_les_droits(curseur)
        self.stdout.write("Rôle de l'application prêt.")
