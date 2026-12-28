from django.db import migrations, models

# Les ventes déjà faites reçoivent un numéro, dans l'ordre de leur arrivée, et le compteur
# de chaque imprimerie repart de là. Seule cette migration peut modifier une vente.
NUMEROTER_LES_VENTES_PASSEES = """
    ALTER TABLE ventes_vente DISABLE TRIGGER ajout_seul;
    UPDATE ventes_vente SET numero = rangs.rang
        FROM (
            SELECT id, row_number() OVER (
                PARTITION BY organisation_id ORDER BY recue_le, id
            ) AS rang
            FROM ventes_vente
        ) AS rangs
        WHERE rangs.id = ventes_vente.id;
    ALTER TABLE ventes_vente ENABLE TRIGGER ajout_seul;
    INSERT INTO numerotation_compteur (id, organisation_id, type, dernier)
        SELECT gen_random_uuid(), organisation_id, 'recu', max(numero)
        FROM ventes_vente GROUP BY organisation_id;
"""


class Migration(migrations.Migration):

    dependencies = [
        ("ventes", "0003_prix_minimum"),
        ("numerotation", "0002_securite"),
    ]

    operations = [
        migrations.AddField(
            model_name="vente",
            name="montant_tva",
            field=models.PositiveBigIntegerField(default=0, verbose_name="dont TVA, en FCFA"),
        ),
        migrations.AddField(
            model_name="vente",
            name="numero_appareil",
            field=models.PositiveIntegerField(null=True),
        ),
        migrations.AddField(
            model_name="vente",
            name="numero",
            field=models.PositiveIntegerField(null=True),
        ),
        migrations.RunSQL(NUMEROTER_LES_VENTES_PASSEES, migrations.RunSQL.noop),
        migrations.AlterField(
            model_name="vente",
            name="numero",
            field=models.PositiveIntegerField(),
        ),
        migrations.AddConstraint(
            model_name="vente",
            constraint=models.UniqueConstraint(
                fields=("organisation", "numero"), name="vente_numero_unique"
            ),
        ),
    ]
