"""Registre des modules : la « multiprise » sur laquelle chaque module se branche.

Un module décrit dans son `manifeste.py` ce qu'il apporte (permissions, événements,
opérations, abonnements, données de référence). Le noyau ne connaît que ces
descriptions, jamais les modules eux-mêmes.
"""

from collections.abc import Callable, Iterable
from dataclasses import dataclass, field
from typing import Any

from django.db.models import TextChoices


class Role(TextChoices):
    PROPRIETAIRE = "proprietaire", "Propriétaire"
    GERANT = "gerant", "Gérant"
    VENDEUR = "vendeur", "Vendeur"
    OPERATEUR = "operateur", "Opérateur"


@dataclass(frozen=True)
class Permission:
    code: str
    libelle: str
    roles: set[Role]


@dataclass(frozen=True)
class TypeEvenement:
    """Un fait accompli que le module annonce, par exemple « client.cree »."""

    type: str
    version: int = 1


@dataclass(frozen=True)
class Abonne:
    """La réaction d'un module à un événement.

    Immédiat : exécuté dans la même transaction (stock, caisse).
    Différé : exécuté ensuite par le worker (marges, rapports, notifications).
    """

    code: str
    evenement: str
    fonction: Callable[[Any], None]
    differe: bool = False


@dataclass(frozen=True)
class Resultat:
    """Ce qu'une opération a changé. Le noyau en tire la ligne du journal d'audit."""

    objet_type: str
    objet_id: Any
    avant: dict | None
    apres: dict | None


@dataclass(frozen=True)
class TypeOperation:
    """Une écriture que les appareils peuvent demander, par exemple « client.creer »."""

    type: str
    permission: str
    serializer: type
    appliquer: Callable[[dict], Resultat]
    version: int = 1


@dataclass(frozen=True)
class Reference:
    """Des données que l'appareil garde en local pour travailler sans connexion.

    `lire(depuis)` renvoie les fiches modifiées depuis cette date, ou toutes si None.
    """

    code: str
    permission: str
    lire: Callable[[Any], Iterable[dict]]


@dataclass(frozen=True)
class Module:
    code: str
    nom: str
    niveau: int  # 0 = noyau, puis 1, 2, 3 pour V1, V2, V3
    dependances: tuple[str, ...] = ()
    permissions: tuple[Permission, ...] = ()
    evenements: tuple[TypeEvenement, ...] = ()
    abonnes: tuple[Abonne, ...] = ()
    operations: tuple[TypeOperation, ...] = ()
    references: tuple[Reference, ...] = ()
    urls: str | None = None


@dataclass
class Registre:
    _modules: dict[str, Module] = field(default_factory=dict)

    def enregistrer(self, module: Module) -> None:
        if module.code in self._modules:
            raise ValueError(f"Le module « {module.code} » est déjà enregistré.")
        self._modules[module.code] = module

    def modules(self) -> list[Module]:
        return list(self._modules.values())

    def module(self, code: str) -> Module | None:
        return self._modules.get(code)

    def evenement(self, type_: str, version: int) -> TypeEvenement | None:
        return next(
            (
                e
                for m in self.modules()
                for e in m.evenements
                if (e.type, e.version) == (type_, version)
            ),
            None,
        )

    def abonnes(self, evenement: str) -> list[tuple[Module, Abonne]]:
        return [(m, a) for m in self.modules() for a in m.abonnes if a.evenement == evenement]

    def abonne(self, code: str) -> tuple[Module, Abonne] | None:
        return next(((m, a) for m in self.modules() for a in m.abonnes if a.code == code), None)

    def operation(self, type_: str, version: int) -> tuple[Module, TypeOperation] | None:
        return next(
            (
                (m, o)
                for m in self.modules()
                for o in m.operations
                if (o.type, o.version) == (type_, version)
            ),
            None,
        )

    def erreurs(self) -> list[str]:
        """Contrôles de cohérence, lancés au démarrage (voir verifications.py)."""
        erreurs = []
        evenements = {e.type for m in self.modules() for e in m.evenements}
        permissions = {p.code for m in self.modules() for p in m.permissions}

        def doublons(quoi, codes):
            codes = list(codes)
            for code in sorted({str(c) for c in codes if codes.count(c) > 1}):
                erreurs.append(f"{quoi} déclaré deux fois : {code}.")

        doublons("Permission", (p.code for m in self.modules() for p in m.permissions))
        doublons("Événement", ((e.type, e.version) for m in self.modules() for e in m.evenements))
        doublons("Opération", ((o.type, o.version) for m in self.modules() for o in m.operations))
        doublons("Abonné", (a.code for m in self.modules() for a in m.abonnes))
        doublons("Référence", (r.code for m in self.modules() for r in m.references))

        for module in self.modules():
            for code in module.dependances:
                dependance = self.module(code)
                if dependance is None:
                    erreurs.append(f"{module.code} dépend de « {code} », qui n'existe pas.")
                elif dependance.niveau > module.niveau:
                    erreurs.append(
                        f"{module.code} (V{module.niveau}) ne peut pas dépendre de "
                        f"{code} (V{dependance.niveau}), plus récent."
                    )
            for abonne in module.abonnes:
                if abonne.evenement not in evenements:
                    erreurs.append(f"{abonne.code} écoute « {abonne.evenement} », jamais émis.")
            for element in (*module.operations, *module.references):
                if element.permission not in permissions:
                    erreurs.append(
                        f"{module.code} utilise la permission inconnue « {element.permission} »."
                    )
        return erreurs


registre = Registre()
