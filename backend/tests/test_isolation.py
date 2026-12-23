import pytest
from django.apps import apps
from django.core.management import call_command
from django.db import ProgrammingError, connection, transaction

from modules.clients.models import Client
from noyau.audit.models import EntreeAudit
from noyau.contexte import ContexteAbsent
from noyau.identite.models import Utilisateur

from .conftest import nouveau_client

# Tables d'imprimerie volontairement sans isolation PostgreSQL (voir la classe Utilisateur).
EXCEPTIONS = {Utilisateur._meta.db_table}


def test_toute_table_d_imprimerie_est_isolee():
    """Échoue si un nouveau module oublie `activer_rls` dans sa migration."""
    attendues = {
        modele._meta.db_table
        for modele in apps.get_models()
        if any(champ.name == "organisation" for champ in modele._meta.fields)
    } - EXCEPTIONS
    with connection.cursor() as curseur:
        curseur.execute(
            """SELECT c.relname FROM pg_class c JOIN pg_policy p ON p.polrelid = c.oid
               WHERE c.relrowsecurity"""
        )
        isolees = {ligne[0] for ligne in curseur.fetchall()}
    assert attendues <= isolees


def test_une_imprimerie_ne_voit_pas_les_clients_d_une_autre(askia, autre):
    askia.envoyer(nouveau_client("Client d'Askia"))
    autre.envoyer(nouveau_client("Client de l'autre"))

    assert [c["nom"] for c in askia.api().get("/api/v1/clients/").data] == ["Client d'Askia"]
    assert [c["nom"] for c in autre.api().get("/api/v1/clients/").data] == ["Client de l'autre"]


def test_postgres_bloque_meme_une_requete_sans_filtre(askia, autre):
    askia.envoyer(nouveau_client())
    with autre.contexte(), connection.cursor() as curseur:
        curseur.execute("SELECT count(*) FROM clients_client")
        assert curseur.fetchone()[0] == 0


def test_postgres_refuse_d_ecrire_chez_une_autre(askia, autre):
    with pytest.raises(ProgrammingError, match="row-level security"), autre.contexte():
        Client.objects.bulk_create([Client(nom="Intrus", organisation=askia.organisation)])


def test_sans_contexte_aucune_lecture(askia):
    with pytest.raises(ContexteAbsent):
        Client.objects.count()
    with connection.cursor() as curseur:
        curseur.execute("SELECT count(*) FROM organisations_organisation")
        assert curseur.fetchone()[0] == 0


def test_le_contexte_imbrique_revient_a_l_imprimerie_precedente(askia, autre):
    askia.envoyer(nouveau_client())
    with askia.contexte():
        with autre.contexte():
            assert Client.objects.count() == 0
        assert Client.objects.count() == 1
        with pytest.raises(RuntimeError), autre.contexte():
            raise RuntimeError
        assert Client.objects.count() == 1


def test_le_journal_ne_peut_etre_ni_modifie_ni_efface(askia):
    askia.envoyer(nouveau_client())
    with askia.contexte():
        for action in (
            lambda: EntreeAudit.objects.update(acteur_nom="Quelqu'un d'autre"),
            lambda: EntreeAudit.objects.all().delete(),
        ):
            with pytest.raises(Exception, match="ajout seul"), transaction.atomic():
                action()
        assert EntreeAudit.objects.count() == 1


def test_verification_au_demarrage():
    call_command("verifier_isolation")
