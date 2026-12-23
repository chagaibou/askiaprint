from django.apps import AppConfig


class DepensesConfig(AppConfig):
    name = "modules.depenses"

    def ready(self):
        from noyau.registre import registre

        from .manifeste import MODULE

        registre.enregistrer(MODULE)
