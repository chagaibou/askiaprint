from drf_spectacular.utils import extend_schema
from rest_framework.response import Response

from noyau.api import VueOrganisation

from .serializers import PrestationSerializer
from .services import lister_prestations


class PrestationsVue(VueOrganisation):
    permission_requise = "catalogue.voir"

    @extend_schema(responses=PrestationSerializer(many=True))
    def get(self, request):
        return Response(lister_prestations())
