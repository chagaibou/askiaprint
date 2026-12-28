from uuid import UUID

from django.contrib.auth import authenticate, login, logout, update_session_auth_hash
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import ensure_csrf_cookie
from drf_spectacular.utils import extend_schema
from rest_framework.exceptions import AuthenticationFailed, NotFound
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from noyau.api import VueOrganisation
from noyau.audit import services as audit
from noyau.contexte import ouvrir_contexte
from noyau.organisations.models import Boutique, Organisation
from noyau.organisations.services import modules_actifs

from . import employes
from .models import Utilisateur, normaliser_identifiant
from .serializers import (
    ActivationSerializer,
    AppareilSerializer,
    ConnexionSerializer,
    EmployeEtMotDePasseSerializer,
    EmployeSaisieSerializer,
    EmployeSerializer,
    MoiSerializer,
    MotDePasseSerializer,
)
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
            "mot_de_passe_provisoire": utilisateur.mot_de_passe_provisoire,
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
        identifiant = saisie.validated_data["identifiant"]
        # Les comptes d'avant la normalisation gardent leur identifiant tel qu'il fut saisi.
        for essai in dict.fromkeys(
            [normaliser_identifiant(identifiant), identifiant.strip().lower()]
        ):
            utilisateur = authenticate(
                request._request, username=essai, password=saisie.validated_data["mot_de_passe"]
            )
            if utilisateur is not None:
                break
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
    accepte_mot_de_passe_provisoire = True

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


class MotDePasseVue(VueOrganisation):
    """Chacun change son propre mot de passe."""

    accepte_mot_de_passe_provisoire = True
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "connexion"

    @extend_schema(request=MotDePasseSerializer, responses=MoiSerializer)
    def post(self, request):
        saisie = MotDePasseSerializer(data=request.data, context={"utilisateur": request.user})
        saisie.is_valid(raise_exception=True)
        employes.changer_mot_de_passe(request.user, saisie.validated_data["nouveau"])
        # Les autres appareils sont déconnectés, pas celui-ci.
        update_session_auth_hash(request._request, request.user)
        return Response(_moi(request.user))


class _VueEmployes(VueOrganisation):
    permission_requise = "employes.gerer"

    def employe(self, employe_id: UUID) -> Utilisateur:
        employe = employes.trouver_employe(employe_id)
        if employe is None:
            raise NotFound("Cet employé n'existe pas.")
        return employe


class EmployesVue(_VueEmployes):
    """Hors du chemin des opérations : gérer un compte demande une connexion internet."""

    @extend_schema(responses=EmployeSerializer(many=True))
    def get(self, request):
        return Response(EmployeSerializer(employes.lister_employes(), many=True).data)

    @extend_schema(request=EmployeSaisieSerializer, responses={201: EmployeEtMotDePasseSerializer})
    def post(self, request):
        saisie = EmployeSaisieSerializer(data=request.data)
        saisie.is_valid(raise_exception=True)
        employe, mot_de_passe = employes.creer_employe(**saisie.validated_data)
        return Response(_avec_mot_de_passe(employe, mot_de_passe), status=201)


class EmployeVue(_VueEmployes):
    @extend_schema(request=EmployeSaisieSerializer, responses=EmployeSerializer)
    def put(self, request, employe_id: UUID):
        employe = self.employe(employe_id)
        saisie = EmployeSaisieSerializer(employe, data=request.data)
        saisie.is_valid(raise_exception=True)
        employes.modifier_employe(employe, **saisie.validated_data)
        return Response(EmployeSerializer(employe).data)


class ActivationVue(_VueEmployes):
    @extend_schema(request=ActivationSerializer, responses=EmployeSerializer)
    def post(self, request, employe_id: UUID):
        saisie = ActivationSerializer(data=request.data)
        saisie.is_valid(raise_exception=True)
        employe = self.employe(employe_id)
        employes.activer_employe(employe, saisie.validated_data["actif"])
        return Response(EmployeSerializer(employe).data)


class MotDePasseProvisoireVue(_VueEmployes):
    """En cas d'oubli : donne un nouveau mot de passe et déconnecte la personne partout."""

    @extend_schema(request=None, responses=EmployeEtMotDePasseSerializer)
    def post(self, request, employe_id: UUID):
        employe = self.employe(employe_id)
        return Response(_avec_mot_de_passe(employe, employes.donner_mot_de_passe(employe)))


def _avec_mot_de_passe(employe: Utilisateur, mot_de_passe: str) -> dict:
    return EmployeEtMotDePasseSerializer({"employe": employe, "mot_de_passe": mot_de_passe}).data
