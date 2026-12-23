from drf_spectacular.utils import extend_schema
from rest_framework.response import Response

from noyau.api import VueOrganisation

from .serializers import (
    ArticleAvecNiveauxSerializer,
    CompositionSerializer,
    HistoriqueSerializer,
    SaisieSerializer,
)
from .services import lister_articles, lister_compositions, lister_saisies_avant


class ArticlesVue(VueOrganisation):
    permission_requise = "stock.voir"

    @extend_schema(responses=ArticleAvecNiveauxSerializer(many=True))
    def get(self, request):
        return Response(lister_articles())


class CompositionsVue(VueOrganisation):
    permission_requise = "stock.voir"

    @extend_schema(responses=CompositionSerializer(many=True))
    def get(self, request):
        return Response(lister_compositions())


class SaisiesVue(VueOrganisation):
    """Les saisies trop anciennes pour être restées sur l'appareil, par pages."""

    permission_requise = "stock.voir"

    @extend_schema(parameters=[HistoriqueSerializer], responses=SaisieSerializer(many=True))
    def get(self, request):
        parametres = HistoriqueSerializer(data=request.query_params)
        parametres.is_valid(raise_exception=True)
        demande = parametres.validated_data
        return Response(lister_saisies_avant(demande["article"], demande["avant"]))
