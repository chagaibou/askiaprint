from drf_spectacular.utils import extend_schema
from rest_framework.response import Response

from noyau.api import VueOrganisation

from .serializers import AvantSerializer, CaisseSerializer
from .services import lister_caisses_avant


class CaissesVue(VueOrganisation):
    """Les caisses trop anciennes pour être restées sur l'appareil, par pages."""

    permission_requise = "caisse.controler"

    @extend_schema(parameters=[AvantSerializer], responses=CaisseSerializer(many=True))
    def get(self, request):
        parametres = AvantSerializer(data=request.query_params)
        parametres.is_valid(raise_exception=True)
        return Response(lister_caisses_avant(parametres.validated_data["avant"]))
