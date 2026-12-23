"""Un module « V2 » fictif : il se branche sur Clients sans qu'une ligne de Clients change."""

from noyau.registre import Abonne, Module

from .models import Bienvenue


def accueillir(evenement):
    Bienvenue.objects.create(client_id=evenement.donnees["id"], canal="immediat")


def accueillir_plus_tard(evenement):
    Bienvenue.objects.create(client_id=evenement.donnees["id"], canal="differe")


MODULE = Module(
    code="demo",
    nom="Démo",
    niveau=2,
    dependances=("clients",),
    abonnes=(
        Abonne("demo.accueillir", "client.cree", accueillir),
        Abonne("demo.accueillir_plus_tard", "client.cree", accueillir_plus_tard, differe=True),
    ),
)
