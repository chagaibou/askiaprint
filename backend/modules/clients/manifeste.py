from noyau.registre import (
    Module,
    Permission,
    Reference,
    Role,
    TypeEvenement,
    TypeOperation,
)

from . import operations, services
from .serializers import ClientCreerSerializer, ClientModifierSerializer

TOUS = {Role.PROPRIETAIRE, Role.GERANT, Role.OPERATEUR}

MODULE = Module(
    code="clients",
    nom="Clients",
    niveau=1,
    permissions=(
        Permission("clients.voir", "Voir les clients", TOUS),
        Permission(
            "clients.gerer", "Ajouter et modifier un client", {Role.PROPRIETAIRE, Role.GERANT}
        ),
    ),
    evenements=(TypeEvenement("client.cree"), TypeEvenement("client.modifie")),
    operations=(
        TypeOperation("client.creer", "clients.gerer", ClientCreerSerializer, operations.creer),
        TypeOperation(
            "client.modifier", "clients.gerer", ClientModifierSerializer, operations.modifier
        ),
    ),
    references=(Reference("clients", "clients.voir", services.lister_clients),),
    urls="modules.clients.urls",
)
