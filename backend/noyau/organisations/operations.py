from noyau.contexte import contexte_actuel
from noyau.evenements.services import publier
from noyau.registre import Resultat
from noyau.synchronisation.services import RefusOperation

from .models import Organisation
from .serializers import ImprimerieSerializer


def modifier(donnees: dict) -> Resultat:
    """Change le nom ou les coordonnées de l'imprimerie en cours, jamais d'une autre."""
    # Verrou léger : il n'arrête pas les ventes, qui citent seulement l'imprimerie.
    imprimerie = Organisation.objects.select_for_update(no_key=True).get(
        id=contexte_actuel().organisation_id
    )
    if imprimerie.version != donnees["version"]:
        raise RefusOperation("Ces informations ont été modifiées entre-temps.")
    avant = ImprimerieSerializer(imprimerie).data
    for champ in ("nom", "adresse", "telephone"):
        setattr(imprimerie, champ, donnees[champ])
    imprimerie.version += 1
    imprimerie.save()
    apres = ImprimerieSerializer(imprimerie).data
    publier("imprimerie.modifiee", apres)
    return Resultat("imprimerie", imprimerie.id, avant, apres)
