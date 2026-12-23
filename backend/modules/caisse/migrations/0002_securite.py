from django.db import migrations

from noyau.securite import activer_rls, rendre_immuable

TABLES = (
    "caisse_session",
    "caisse_cloture",
    "caisse_comptage",
    "caisse_explication",
    "caisse_mouvement",
)


class Migration(migrations.Migration):
    dependencies = [("caisse", "0001_initial")]

    operations = [
        *[activer_rls(table) for table in TABLES],
        # Une caisse clôturée ne se corrige pas : on ajoute une explication.
        *[rendre_immuable(table) for table in TABLES],
    ]
