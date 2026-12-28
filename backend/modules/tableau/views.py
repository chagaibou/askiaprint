from drf_spectacular.utils import extend_schema
from rest_framework.response import Response

from noyau.api import VueOrganisation

from .serializers import PeriodeSerializer, TableauSerializer
from .services import composer_tableau


class TableauVue(VueOrganisation):
    permission_requise = "tableau.voir"

    @extend_schema(parameters=[PeriodeSerializer], responses=TableauSerializer)
    def get(self, request):
        parametres = PeriodeSerializer(data=request.query_params)
        parametres.is_valid(raise_exception=True)
        return Response(composer_tableau(parametres.validated_data["periode"]))
