from django.db import migrations

from noyau.securite import activer_rls, rendre_immuable

TABLES = (
    "stock_article",
    "stock_composition",
    "stock_lignecomposition",
    "stock_saisie",
    "stock_annulation",
    "stock_mouvement",
)


class Migration(migrations.Migration):
    dependencies = [("stock", "0001_initial")]

    operations = [
        *[activer_rls(table) for table in TABLES],
        # Une fiche ou un réglage se corrige. Ce qui a fait bouger le papier, non.
        *[
            rendre_immuable(table)
            for table in ("stock_saisie", "stock_annulation", "stock_mouvement")
        ],
    ]
