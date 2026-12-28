from noyau.registre import Module, Permission, Role

MODULE = Module(
    code="tableau",
    nom="Tableau de bord",
    niveau=1,
    # Dépenses, Caisse et Stock peuvent rester éteints : leur partie n'est alors pas affichée.
    dependances=("ventes",),
    permissions=(Permission("tableau.voir", "Voir le tableau de bord", {Role.PROPRIETAIRE}),),
    urls="modules.tableau.urls",
)
