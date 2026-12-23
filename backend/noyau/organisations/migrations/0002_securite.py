from django.db import migrations

from noyau.securite import activer_rls


class Migration(migrations.Migration):
    dependencies = [("organisations", "0001_initial")]

    operations = [
        activer_rls("organisations_organisation", colonne="id"),
        activer_rls("organisations_boutique"),
        activer_rls("organisations_moduleactif"),
    ]
