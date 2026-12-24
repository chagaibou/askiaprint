from .models import Compteur


def numero_suivant(type_: str) -> int:
    """Le numéro qui suit, sans trou ni doublon, pour l'imprimerie en cours.

    Le compteur reste verrouillé jusqu'à la fin de la transaction : si l'opération échoue,
    le numéro n'est pas consommé.
    """
    compteur, _ = Compteur.objects.select_for_update().get_or_create(type=type_)
    compteur.dernier += 1
    compteur.save()
    return compteur.dernier
