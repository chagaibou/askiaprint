import django.utils.timezone
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [("organisations", "0002_securite")]

    operations = [
        migrations.AddField(
            model_name="organisation",
            name="adresse",
            field=models.CharField(blank=True, max_length=200),
        ),
        migrations.AddField(
            model_name="organisation",
            name="telephone",
            field=models.CharField(blank=True, max_length=60),
        ),
        migrations.AddField(
            model_name="organisation",
            name="version",
            field=models.PositiveIntegerField(default=1, editable=False),
        ),
        migrations.AddField(
            model_name="organisation",
            name="modifie_le",
            field=models.DateTimeField(auto_now=True, default=django.utils.timezone.now),
            preserve_default=False,
        ),
    ]
