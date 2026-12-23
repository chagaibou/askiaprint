from django.apps import AppConfig


class StockConfig(AppConfig):
    name = "modules.stock"

    def ready(self):
        from noyau.registre import registre

        from .manifeste import MODULE

        registre.enregistrer(MODULE)
