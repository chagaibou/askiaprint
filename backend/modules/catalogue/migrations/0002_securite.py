from django.db import migrations

from noyau.securite import activer_rls


class Migration(migrations.Migration):
    dependencies = [("catalogue", "0001_initial")]

    operations = [
        activer_rls("catalogue_prestation"),
    ]
