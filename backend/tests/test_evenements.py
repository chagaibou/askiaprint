import pytest
from django.core.management import call_command
from procrastinate.contrib.django.models import ProcrastinateJob

from noyau.evenements.models import Evenement
from noyau.evenements.services import publier, rejouer, traiter_par_code
from noyau.organisations.services import activer_module

from .conftest import nouveau_client
from .module_demo.models import Bienvenue


def canaux():
    return sorted(Bienvenue.objects.values_list("canal", flat=True))


def test_un_module_v2_reagit_sans_modifier_la_v1(askia):
    with askia.contexte():
        activer_module("demo")
    askia.envoyer(nouveau_client())

    with askia.contexte():
        assert canaux() == ["immediat"]
        tache = ProcrastinateJob.objects.get(task_name="evenements.traiter")
    # Le worker peut recevoir deux fois la même tâche : un seul effet.
    for _ in range(2):
        traiter_par_code(
            tache.args["organisation_id"], tache.args["evenement_id"], tache.args["abonne"]
        )
    with askia.contexte():
        assert canaux() == ["differe", "immediat"]


def test_un_module_eteint_ne_recoit_rien(askia):
    askia.envoyer(nouveau_client())
    with askia.contexte():
        assert canaux() == []
    assert not ProcrastinateJob.objects.exists()


def test_activer_un_module_reprend_l_historique(askia, autre):
    askia.envoyer(nouveau_client(), nouveau_client())
    autre.envoyer(nouveau_client())
    call_command("activer_module", "demo", organisation=askia.organisation.id)
    with askia.contexte():
        assert canaux() == ["differe", "differe", "immediat", "immediat"]
        assert rejouer("demo.accueillir") == 0
    with autre.contexte():
        assert canaux() == []


def test_un_evenement_non_declare_est_refuse(askia):
    with askia.contexte():
        with pytest.raises(ValueError, match="non déclaré"):
            publier("client.disparu", {})
        assert not Evenement.objects.exists()
