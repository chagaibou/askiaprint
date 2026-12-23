from noyau.evenements.services import publier
from noyau.registre import Resultat
from noyau.synchronisation.services import RefusOperation

from .models import Prestation
from .serializers import PrestationSerializer

CHAMPS = ("nom", "prix_unitaire", "prix_minimum", "favori", "actif")


def creer(donnees: dict) -> Resultat:
    if Prestation.objects.filter(id=donnees["id"]).exists():
        raise RefusOperation("Cette prestation existe déjà.")
    prestation = Prestation.objects.create(
        id=donnees["id"], **{c: donnees[c] for c in CHAMPS if c in donnees}
    )
    apres = PrestationSerializer(prestation).data
    publier("prestation.creee", apres)
    return Resultat("prestation", prestation.id, None, apres)


def modifier(donnees: dict) -> Resultat:
    prestation = Prestation.objects.select_for_update().filter(id=donnees["id"]).first()
    if prestation is None:
        raise RefusOperation("Cette prestation n'existe pas.")
    if prestation.version != donnees["version"]:
        raise RefusOperation("Ce tarif a été modifié entre-temps par quelqu'un d'autre.")
    avant = PrestationSerializer(prestation).data
    for champ in CHAMPS:
        if champ in donnees:
            setattr(prestation, champ, donnees[champ])
    prestation.version += 1
    prestation.save()
    apres = PrestationSerializer(prestation).data
    publier("prestation.modifiee", apres)
    return Resultat("prestation", prestation.id, avant, apres)
