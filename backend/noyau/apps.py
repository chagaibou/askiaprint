from django.apps import AppConfig


class NoyauConfig(AppConfig):
    name = "noyau"
    label = "noyau"

    def ready(self):
        from . import verifications  # noqa: F401
        from .manifeste import NOYAU
        from .registre import registre

        registre.enregistrer(NOYAU)
