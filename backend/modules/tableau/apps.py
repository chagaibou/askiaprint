from django.apps import AppConfig


class TableauConfig(AppConfig):
    name = "modules.tableau"

    def ready(self):
        from noyau.registre import registre

        from .manifeste import MODULE

        registre.enregistrer(MODULE)
