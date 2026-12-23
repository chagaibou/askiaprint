from django.apps import AppConfig


class ClientsConfig(AppConfig):
    name = "modules.clients"

    def ready(self):
        from noyau.registre import registre

        from .manifeste import MODULE

        registre.enregistrer(MODULE)
