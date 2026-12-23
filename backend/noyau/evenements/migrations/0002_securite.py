from django.db import migrations

from noyau.securite import activer_rls, rendre_immuable


class Migration(migrations.Migration):
    dependencies = [("evenements", "0001_initial")]

    operations = [
        activer_rls("evenements_evenement"),
        activer_rls("evenements_traitementevenement"),
        rendre_immuable("evenements_evenement"),
    ]
