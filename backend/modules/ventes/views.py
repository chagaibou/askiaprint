from drf_spectacular.utils import extend_schema
from rest_framework.response import Response

from noyau.api import VueOrganisation

from .serializers import JourSerializer, VenteSerializer
from .services import lister_ventes_du_jour


class VentesVue(VueOrganisation):
    permission_requise = "ventes.voir"

    @extend_schema(parameters=[JourSerializer], responses=VenteSerializer(many=True))
    def get(self, request):
        parametres = JourSerializer(data=request.query_params)
        parametres.is_valid(raise_exception=True)
        return Response(lister_ventes_du_jour(parametres.validated_data["jour"]))
