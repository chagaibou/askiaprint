from django.db import migrations

from noyau.securite import activer_rls, rendre_immuable


class Migration(migrations.Migration):
    dependencies = [("audit", "0001_initial")]

    operations = [
        activer_rls("audit_entreeaudit"),
        rendre_immuable("audit_entreeaudit"),
    ]
