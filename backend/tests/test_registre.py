from noyau.registre import Abonne, Module, Registre, registre


def test_le_registre_reel_est_coherent():
    assert registre.erreurs() == []


def test_un_module_v1_ne_depend_pas_d_un_module_v2():
    essai = Registre()
    essai.enregistrer(Module("ventes", "Ventes", 1, dependances=("production",)))
    essai.enregistrer(Module("production", "Production", 2))
    assert "plus récent" in essai.erreurs()[0]


def test_ecouter_un_evenement_inexistant_est_signale():
    essai = Registre()
    essai.enregistrer(
        Module("marges", "Marges", 2, abonnes=(Abonne("marges.x", "vente.validee", print),))
    )
    assert "jamais émis" in essai.erreurs()[0]
