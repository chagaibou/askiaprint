from drf_spectacular.utils import extend_schema
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from noyau.api import PermissionNommee, VueOrganisation
from noyau.contexte import ouvrir_contexte
from noyau.identite.models import Appareil

from .serializers import (
    DepuisSerializer,
    LotSerializer,
    ReferencesSerializer,
    ResultatLotSerializer,
)
from .services import appliquer_lot, lire_references


class OperationsVue(APIView):
    """Seule porte d'entrée des écritures métier, en ligne comme hors ligne.

    Elle n'ouvre pas de contexte global : chaque opération a sa propre transaction, pour
    qu'une panne au milieu du lot n'annule pas les opérations déjà appliquées.
    """

    # Un mot de passe provisoire bloque l'envoi entier : les saisies restent sur l'appareil,
    # au lieu d'être refusées une par une.
    permission_classes = [PermissionNommee]
    permission_requise = None
    accepte_mot_de_passe_provisoire = False

    @extend_schema(request=LotSerializer, responses=ResultatLotSerializer)
    def post(self, request):
        lot = LotSerializer(data=request.data)
        lot.is_valid(raise_exception=True)
        appareil_id = lot.validated_data["appareil_id"]
        if lot.validated_data["utilisateur_id"] != request.user.id:
            raise PermissionDenied("Ces opérations ont été saisies par une autre personne.")
        with ouvrir_contexte(request.user.organisation_id):
            if not Appareil.objects.filter(id=appareil_id).exists():
                raise ValidationError({"appareil_id": "Cet appareil n'est pas enregistré."})
        resultats = appliquer_lot(request.user, appareil_id, lot.validated_data["operations"])
        return Response(ResultatLotSerializer({"resultats": resultats}).data)


class ReferencesVue(VueOrganisation):
    @extend_schema(parameters=[DepuisSerializer], responses=ReferencesSerializer)
    def get(self, request):
        parametres = DepuisSerializer(data=request.query_params)
        parametres.is_valid(raise_exception=True)
        references = lire_references(request.user, parametres.validated_data["depuis"])
        return Response(ReferencesSerializer(references).data)
