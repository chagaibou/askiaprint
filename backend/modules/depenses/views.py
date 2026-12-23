from drf_spectacular.utils import extend_schema
from rest_framework.response import Response

from noyau.api import VueOrganisation

from .serializers import DepenseSerializer, MoisSerializer
from .services import lister_depenses_du_mois


class DepensesVue(VueOrganisation):
    permission_requise = "depenses.voir"

    @extend_schema(parameters=[MoisSerializer], responses=DepenseSerializer(many=True))
    def get(self, request):
        parametres = MoisSerializer(data=request.query_params)
        parametres.is_valid(raise_exception=True)
        return Response(lister_depenses_du_mois(parametres.validated_data["mois"]))
