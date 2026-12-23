from django.core import checks

from .registre import registre


@checks.register()
def verifier_registre(app_configs, **kwargs):
    return [checks.Error(erreur, id="noyau.E001") for erreur in registre.erreurs()]
