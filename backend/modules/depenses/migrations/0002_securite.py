from django.db import migrations

from noyau.securite import activer_rls, rendre_immuable

TABLES = ("depenses_depense", "depenses_annulation")


class Migration(migrations.Migration):
    dependencies = [("depenses", "0001_initial")]

    operations = [
        *[activer_rls(table) for table in TABLES],
        # On n'efface ni ne corrige une dépense : on l'annule.
        *[rendre_immuable(table) for table in TABLES],
    ]
