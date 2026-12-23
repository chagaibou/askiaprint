from django.apps import AppConfig


class CatalogueConfig(AppConfig):
    name = "modules.catalogue"

    def ready(self):
        from noyau.registre import registre

        from .manifeste import MODULE

        registre.enregistrer(MODULE)
