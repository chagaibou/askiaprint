"""Service public du module Tableau de bord.

Il n'a aucune table : il demande ses chiffres au service de chaque module, à chaque lecture.
"""

from modules.caisse.services import decrire_clotures
from modules.depenses.services import resumer_depenses
from modules.stock.services import lister_comptages_en_ecart
from modules.ventes.services import cumuler_ventes, detailler_ventes
from noyau.organisations.services import modules_actifs

from .periodes import bornes


def composer_tableau(periode: str) -> dict:
    p = bornes(periode)
    allumes = {module.code for module in modules_actifs()}
    depenses = "depenses" in allumes
    return {
        "ventes": detailler_ventes(p.debut, p.fin),
        "depenses": resumer_depenses(p.debut, p.fin) if depenses else None,
        "caisse": decrire_clotures(p.debut, p.fin) if "caisse" in allumes else None,
        "stock": (
            {"comptages_en_ecart": lister_comptages_en_ecart(p.debut, p.fin)}
            if "stock" in allumes
            else None
        ),
        "avant": {
            "ventes": cumuler_ventes(p.avant_debut, p.avant_fin)["total"],
            "depenses": resumer_depenses(p.avant_debut, p.avant_fin)["total"] if depenses else None,
        },
    }
