from drf_spectacular.utils import extend_schema
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from .serializers import ErreurApplicationSerializer
from .services import signaler_erreur_application


class ErreursVue(APIView):
    """Reçoit les erreurs des appareils, réservé aux personnes connectées."""

    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "erreurs"

    @extend_schema(request=ErreurApplicationSerializer, responses={204: None})
    def post(self, request):
        saisie = ErreurApplicationSerializer(data=request.data)
        saisie.is_valid(raise_exception=True)
        signaler_erreur_application(
            **saisie.validated_data, navigateur=request.headers.get("User-Agent", "")[:300]
        )
        return Response(status=204)
