from noyau.evenements.services import publier
from noyau.registre import Resultat
from noyau.synchronisation.services import RefusOperation

from .models import Client
from .serializers import ClientSerializer

CHAMPS = ("nom", "telephone", "note")


def creer(donnees: dict) -> Resultat:
    if Client.objects.filter(id=donnees["id"]).exists():
        raise RefusOperation("Ce client existe déjà.")
    client = Client.objects.create(id=donnees["id"], **{c: donnees[c] for c in CHAMPS})
    apres = ClientSerializer(client).data
    publier("client.cree", apres)
    return Resultat("client", client.id, None, apres)


def modifier(donnees: dict) -> Resultat:
    client = Client.objects.select_for_update().filter(id=donnees["id"]).first()
    if client is None:
        raise RefusOperation("Ce client n'existe pas.")
    if client.version != donnees["version"]:
        raise RefusOperation("Cette fiche a été modifiée entre-temps par quelqu'un d'autre.")
    avant = ClientSerializer(client).data
    for champ in CHAMPS:
        setattr(client, champ, donnees[champ])
    client.version += 1
    client.save()
    apres = ClientSerializer(client).data
    publier("client.modifie", apres)
    return Resultat("client", client.id, avant, apres)
