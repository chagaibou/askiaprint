from django.db import migrations

from noyau.securite import activer_rls, rendre_immuable

TABLES = ("ventes_vente", "ventes_ligne", "ventes_annulation")


class Migration(migrations.Migration):
    dependencies = [("ventes", "0001_initial")]

    operations = [
        *[activer_rls(table) for table in TABLES],
        # On n'efface ni ne corrige une vente : on l'annule.
        *[rendre_immuable(table) for table in TABLES],
    ]
