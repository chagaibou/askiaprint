from django.apps import AppConfig


class DemoConfig(AppConfig):
    name = "tests.module_demo"
    label = "demo"

    def ready(self):
        from noyau.registre import registre

        from .manifeste import MODULE

        registre.enregistrer(MODULE)
