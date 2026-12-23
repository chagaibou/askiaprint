"""Le contexte : pour quelle imprimerie, par qui et depuis quel appareil on travaille.

Toute lecture ou écriture métier se fait dans `ouvrir_contexte(...)`. Il ouvre une
transaction et indique l'imprimerie à PostgreSQL, qui bloque alors toute ligne d'une
autre imprimerie, même si une requête a oublié son filtre.
"""

from contextlib import contextmanager
from contextvars import ContextVar
from dataclasses import dataclass
from datetime import datetime
from typing import Any
from uuid import UUID

from django.db import connection, transaction


class ContexteAbsent(RuntimeError):
    pass


@dataclass(frozen=True)
class Contexte:
    organisation_id: UUID
    utilisateur: Any = None
    appareil_id: UUID | None = None
    operation_id: UUID | None = None
    # Heure de la saisie sur l'appareil, quand elle précède l'envoi au serveur.
    horodatage: datetime | None = None


_contexte: ContextVar[Contexte | None] = ContextVar("contexte", default=None)


def contexte_actuel() -> Contexte:
    contexte = _contexte.get()
    if contexte is None:
        raise ContexteAbsent("Aucune imprimerie choisie : utiliser ouvrir_contexte(...).")
    return contexte


def _indiquer_a_postgres(organisation_id) -> None:
    with connection.cursor() as curseur:
        # Le troisième argument limite le réglage à la transaction en cours.
        curseur.execute(
            "SELECT set_config('askiaprint.organisation_id', %s, true)",
            [str(organisation_id or "")],
        )


@contextmanager
def ouvrir_contexte(organisation_id: UUID, **details):
    precedent = _contexte.get()
    contexte = Contexte(organisation_id=organisation_id, **details)
    with transaction.atomic():
        _indiquer_a_postgres(organisation_id)
        jeton = _contexte.set(contexte)
        try:
            yield contexte
        finally:
            _contexte.reset(jeton)
        # En cas d'erreur, l'annulation de la transaction rétablit déjà l'ancienne valeur.
        _indiquer_a_postgres(precedent.organisation_id if precedent else None)
