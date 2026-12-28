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
        if request.user.mot_de_passe_provisoire and not view.accepte_mot_de_passe_provisoire:
            self.message = "Choisissez d'abord votre mot de passe."
            return False
        permission = view.permission_requise
        return permission is None or a_permission(request.user, permission)


class VueOrganisation(APIView):
    """Vue exécutée dans le contexte de l'imprimerie de l'utilisateur."""

    permission_classes = [PermissionNommee]
    permission_requise: str | None = None
    accepte_mot_de_passe_provisoire = False

    def dispatch(self, request, *args, **kwargs):
        if not request.user.is_authenticated:
            return super().dispatch(request, *args, **kwargs)
        with ouvrir_contexte(request.user.organisation_id, utilisateur=request.user):
            return super().dispatch(request, *args, **kwargs)
