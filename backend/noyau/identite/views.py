from django.contrib.auth import authenticate, login, logout
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import ensure_csrf_cookie
from drf_spectacular.utils import extend_schema
from rest_framework.exceptions import AuthenticationFailed
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from noyau.api import VueOrganisation
from noyau.audit import services as audit
from noyau.contexte import ouvrir_contexte
from noyau.organisations.models import Boutique, Organisation
from noyau.organisations.services import modules_actifs

from .serializers import AppareilSerializer, ConnexionSerializer, MoiSerializer
from .services import enregistrer_appareil, permissions_de


def _moi(utilisateur) -> dict:
    return MoiSerializer(
        {
            "id": utilisateur.id,
            "nom": utilisateur.nom,
            "role": utilisateur.role,
            "organisation": Organisation.objects.get(id=utilisateur.organisation_id),
            "boutiques": Boutique.objects.order_by("cree_le"),
            "permissions": sorted(permissions_de(utilisateur)),
            "modules": [m.code for m in modules_actifs() if m.niveau > 0],
        }
    ).data


class ConnexionVue(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "connexion"

    @extend_schema(request=ConnexionSerializer, responses=MoiSerializer)
    def post(self, request):
        saisie = ConnexionSerializer(data=request.data)
        saisie.is_valid(raise_exception=True)
        utilisateur = authenticate(
            request._request,
            username=saisie.validated_data["identifiant"].strip().lower(),
            password=saisie.validated_data["mot_de_passe"],
        )
        if utilisateur is None:
            raise AuthenticationFailed("Identifiant ou mot de passe incorrect.")
        with ouvrir_contexte(utilisateur.organisation_id, utilisateur=utilisateur):
            login(request._request, utilisateur)
            audit.enregistrer("session.ouvrir", "utilisateur", utilisateur.id)
            return Response(_moi(utilisateur))


class DeconnexionVue(APIView):
    @extend_schema(request=None, responses={204: None})
    def post(self, request):
        logout(request._request)
        return Response(status=204)


@method_decorator(ensure_csrf_cookie, name="dispatch")
class MoiVue(VueOrganisation):
    @extend_schema(responses=MoiSerializer)
    def get(self, request):
        return Response(_moi(request.user))


class AppareilsVue(VueOrganisation):
    @extend_schema(request=AppareilSerializer, responses=AppareilSerializer)
    def post(self, request):
        saisie = AppareilSerializer(data=request.data)
        saisie.is_valid(raise_exception=True)
        appareil = enregistrer_appareil(saisie.validated_data["id"], saisie.validated_data["nom"])
        return Response(AppareilSerializer(appareil).data)
