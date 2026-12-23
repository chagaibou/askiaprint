"""Service public du module Clients : la seule porte d'entrée pour les autres modules."""

from uuid import UUID

from .models import Client
from .serializers import ClientSerializer


def obtenir_client(client_id: UUID) -> dict | None:
    client = Client.objects.filter(id=client_id).first()
    return ClientSerializer(client).data if client else None


def lister_clients(modifies_depuis=None) -> list[dict]:
    clients = Client.objects.order_by("nom", "id")
    if modifies_depuis is not None:
        clients = clients.filter(modifie_le__gte=modifies_depuis)
    return ClientSerializer(clients, many=True).data
