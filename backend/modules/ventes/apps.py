from django.apps import AppConfig


class VentesConfig(AppConfig):
    name = "modules.ventes"

    def ready(self):
        from noyau.registre import registre

        from .manifeste import MODULE

        registre.enregistrer(MODULE)
