"""Service public du module Caisse : la seule porte d'entrée pour les autres modules."""

from collections import defaultdict
from datetime import datetime, timedelta

from django.db.models import Count, Q, Sum
from django.utils import timezone

from noyau.contexte import contexte_actuel
from noyau.identite.services import a_permission

from .models import Mouvement, Moyen, Session
from .serializers import CaisseSerializer

__all__ = [
    "CaisseSerializer",
    "decrire",
    "decrire_clotures",
    "lister_caisses_avant",
    "lister_caisses_recentes",
    "obtenir_caisse",
]

# Un mois de caisses reste sur l'appareil : il y en a une par jour, c'est peu.
JOURS_SUR_L_APPAREIL = 31
CAISSES_PAR_PAGE = 31
# Les annonces de Dépenses. Une vente annulée fait aussi sortir de l'argent, mais elle
# corrige une vente : elle se déduit de ce qui a été reçu.
SORTIES = ("depense.validee", "depense.annulee", "remise.validee", "remise.annulee")


def _sessions():
    return (
        Session.objects.select_related("cree_par", "cloture__cree_par")
        .prefetch_related("cloture__comptages", "explications__cree_par")
        .order_by("-cree_le", "id")
    )


def _cloture(session: Session):
    return getattr(session, "cloture", None)


def _suivante(session: Session) -> Session | None:
    return (
        Session.objects.filter(boutique_id=session.boutique_id, cree_le__gt=session.cree_le)
        .order_by("cree_le")
        .first()
    )


def _cumul(mouvements) -> dict:
    cumul = mouvements.aggregate(nombre=Count("id"), montant=Sum("montant"))
    return {"nombre": cumul["nombre"], "montant": cumul["montant"] or 0}


def _signature(trace) -> dict:
    return {"par": trace.cree_par.nom, "le": trace.cree_le}


def decrire(session: Session) -> dict:
    """La caisse et son écart, recalculés à partir des mouvements à chaque lecture."""
    cloture = _cloture(session)
    depuis_l_ouverture = Mouvement.objects.filter(
        boutique_id=session.boutique_id, cree_le__gte=session.cree_le
    )
    pendant, tardifs, ensuite = depuis_l_ouverture, Mouvement.objects.none(), None
    comptes = {}
    if cloture is not None:
        pendant = depuis_l_ouverture.filter(cree_le__lt=cloture.cree_le)
        tardifs = pendant.filter(recu_le__gt=cloture.recue_le)
        ensuite = depuis_l_ouverture.filter(cree_le__gte=cloture.cree_le)
        suivante = _suivante(session)
        if suivante is not None:
            ensuite = ensuite.filter(cree_le__lt=suivante.cree_le)
        comptes = {comptage.moyen: comptage.montant for comptage in cloture.comptages.all()}

    cumuls = {
        moyen: (total, -(sorti or 0))
        for moyen, total, sorti in pendant.values_list("moyen").annotate(
            total=Sum("montant"), sorti=Sum("montant", filter=Q(source_type__in=SORTIES))
        )
    }
    lignes = []
    for moyen in Moyen.values:
        attendu, sorti = cumuls.get(moyen, (0, 0))
        if moyen == Moyen.ESPECES:
            attendu += session.fond
        compte = comptes.get(moyen, 0) if cloture else None
        ecart = compte - attendu if cloture else None
        lignes.append(
            {
                "moyen": moyen,
                "attendu": attendu,
                "sorti": sorti,
                "compte": compte,
                "ecart": ecart,
            }
        )

    vide = {"nombre": 0, "montant": 0}
    return CaisseSerializer(
        {
            "id": session.id,
            "boutique_id": session.boutique_id,
            "fond": session.fond,
            "ouverture": _signature(session),
            "cloture": _signature(cloture) if cloture else None,
            "lignes": lignes,
            "explications": [
                {**_signature(explication), "motif": explication.motif}
                for explication in session.explications.all()
            ],
            "arrives_apres_cloture": _cumul(tardifs) if cloture else vide,
            "caisse_fermee": _cumul(ensuite) if cloture else vide,
        }
    ).data


def obtenir_caisse(session_id) -> dict:
    return decrire(_sessions().get(id=session_id))


def lister_caisses_avant(avant) -> list[dict]:
    return [decrire(s) for s in _sessions().filter(cree_le__lt=avant)[:CAISSES_PAR_PAGE]]


def decrire_clotures(debut: datetime, fin: datetime) -> dict:
    """Les caisses clôturées pendant une période, `fin` non comprise, et celles en écart."""
    sessions = _sessions().filter(cloture__cree_le__gte=debut, cloture__cree_le__lt=fin)
    caisses = [decrire(session) for session in sessions]
    return {
        "clotures": len(caisses),
        "en_ecart": [c for c in caisses if any(ligne["ecart"] for ligne in c["lignes"])],
    }


def _ids_modifies(sessions, depuis) -> set:
    """Parmi ces caisses, celles dont un chiffre a pu changer depuis cette date."""
    recues = Q(recue_le__gte=depuis)
    recues |= Q(cloture__recue_le__gte=depuis) | Q(explications__recue_le__gte=depuis)
    ids = set(Session.objects.filter(recues).values_list("id", flat=True))

    mouvements = defaultdict(list)
    for boutique, instant in Mouvement.objects.filter(recu_le__gte=depuis).values_list(
        "boutique_id", "cree_le"
    ):
        mouvements[boutique].append(instant)
    suivantes = {}
    for session in sessions:  # De la plus récente à la plus ancienne.
        suivante = suivantes.get(session.boutique_id)
        fin = suivante.cree_le if suivante else None
        # Une ouverture reçue en retard reprend des mouvements à la caisse d'avant.
        if (suivante and suivante.recue_le >= depuis) or any(
            session.cree_le <= instant and (fin is None or instant < fin)
            for instant in mouvements[session.boutique_id]
        ):
            ids.add(session.id)
        suivantes[session.boutique_id] = session
    return ids


def _sans_les_montants(caisse: dict) -> dict:
    """Ce que voit un vendeur : la caisse est ouverte ou fermée, par qui et quand."""
    vide = {"nombre": 0, "montant": 0}
    return {
        **caisse,
        "lignes": [],
        "explications": [],
        "arrives_apres_cloture": vide,
        "caisse_fermee": vide,
    }


def lister_caisses_recentes(modifies_depuis=None) -> list[dict]:
    """Les caisses à garder sur l'appareil : le dernier mois, et toute caisse encore ouverte."""
    duree = timedelta(days=JOURS_SUR_L_APPAREIL)
    sessions = _sessions().filter(Q(cree_le__gte=timezone.now() - duree) | Q(cloture__isnull=True))
    if modifies_depuis is not None:
        modifiees = _ids_modifies(sessions, modifies_depuis)
        sessions = [session for session in sessions if session.id in modifiees]
    controle = a_permission(contexte_actuel().utilisateur, "caisse.controler")
    caisses = []
    for session in sessions:
        caisse = decrire(session) if controle else _sans_les_montants(decrire(session))
        # Une caisse ouverte n'expire pas : il faut pouvoir la clôturer.
        if _cloture(session):
            caisse["expire_le"] = (session.cree_le + duree).isoformat()
        caisses.append(caisse)
    return caisses
