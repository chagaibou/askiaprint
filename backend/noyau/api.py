"""Bases communes aux vues de l'API."""

from rest_framework.permissions import BasePermission
from rest_framework.views import APIView

from noyau.identite.services import a_permission

from .contexte import ouvrir_contexte


class PermissionNommee(BasePermission):
    """Contrôle `permission_requise`, par exemple « clients.voir »."""

    message = "Votre rôle ne permet pas cette action."

    def has_permission(self, request, view):
        if not request.user.is_authenticated:
            return False
        permission = view.permission_requise
        return permission is None or a_permission(request.user, permission)


class VueOrganisation(APIView):
    """Vue de lecture exécutée dans le contexte de l'imprimerie de l'utilisateur."""

    permission_classes = [PermissionNommee]
    permission_requise: str | None = None

    def dispatch(self, request, *args, **kwargs):
        if not request.user.is_authenticated:
            return super().dispatch(request, *args, **kwargs)
        with ouvrir_contexte(request.user.organisation_id, utilisateur=request.user):
            return super().dispatch(request, *args, **kwargs)
