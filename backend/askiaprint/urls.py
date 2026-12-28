from django.http import JsonResponse
from django.urls import include, path

from noyau.registre import registre


def sante(_requete):
    return JsonResponse({"etat": "ok"})


urlpatterns = [
    path("api/sante", sante),
    path("api/v1/", include("noyau.identite.urls")),
    path("api/v1/", include("noyau.audit.urls")),
    path("api/v1/", include("noyau.suivi.urls")),
    path("api/v1/synchronisation/", include("noyau.synchronisation.urls")),
    # Chaque module apporte ses routes sous /api/v1/<code du module>/.
    *[
        path(f"api/v1/{module.code}/", include(module.urls))
        for module in registre.modules()
        if module.urls
    ],
]
