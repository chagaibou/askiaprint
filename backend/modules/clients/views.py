from drf_spectacular.utils import extend_schema
from rest_framework.response import Response

from noyau.api import VueOrganisation

from .serializers import ClientSerializer
from .services import lister_clients


class ClientsVue(VueOrganisation):
    permission_requise = "clients.voir"

    @extend_schema(responses=ClientSerializer(many=True))
    def get(self, request):
        return Response(lister_clients())
