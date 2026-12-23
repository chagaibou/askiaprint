from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers
from rest_framework.response import Response

from noyau.api import VueOrganisation

from .models import EntreeAudit

TAILLE_PAGE = 50


class EntreeAuditSerializer(serializers.ModelSerializer):
    appareil = serializers.CharField(source="appareil.code", default=None)

    class Meta:
        model = EntreeAudit
        fields = [
            "id",
            "acteur_nom",
            "action",
            "objet_type",
            "objet_id",
            "avant",
            "apres",
            "appareil",
            "survenu_le",
            "enregistre_le",
        ]


class ParametresJournal(serializers.Serializer):
    page = serializers.IntegerField(min_value=1, max_value=10_000, default=1)


class PageJournalSerializer(serializers.Serializer):
    suivante = serializers.IntegerField(allow_null=True)
    entrees = EntreeAuditSerializer(many=True)


class JournalVue(VueOrganisation):
    permission_requise = "audit.voir"

    @extend_schema(parameters=[OpenApiParameter("page", int)], responses=PageJournalSerializer)
    def get(self, request):
        parametres = ParametresJournal(data=request.query_params)
        parametres.is_valid(raise_exception=True)
        page = parametres.validated_data["page"]
        debut = (page - 1) * TAILLE_PAGE
        entrees = list(
            EntreeAudit.objects.select_related("appareil").order_by("-enregistre_le", "id")[
                debut : debut + TAILLE_PAGE + 1
            ]
        )
        return Response(
            PageJournalSerializer(
                {
                    "suivante": page + 1 if len(entrees) > TAILLE_PAGE else None,
                    "entrees": entrees[:TAILLE_PAGE],
                }
            ).data
        )
