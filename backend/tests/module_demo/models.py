from django.db import models

from noyau.modeles import ModeleIsole


class Bienvenue(ModeleIsole):
    client_id = models.UUIDField()
    canal = models.CharField(max_length=20)

    def __str__(self):
        return self.canal
