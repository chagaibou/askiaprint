from django.db import migrations

from noyau.securite import activer_rls, rendre_immuable


class Migration(migrations.Migration):
    dependencies = [("synchronisation", "0001_initial")]

    operations = [
        activer_rls("synchronisation_operation"),
        rendre_immuable("synchronisation_operation"),
    ]
