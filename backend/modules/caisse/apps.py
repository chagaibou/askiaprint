from django.apps import AppConfig


class CaisseConfig(AppConfig):
    name = "modules.caisse"

    def ready(self):
        from noyau.registre import registre

        from .manifeste import MODULE

        registre.enregistrer(MODULE)
