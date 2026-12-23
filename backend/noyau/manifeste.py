from .registre import Module, Permission, Role

NOYAU = Module(
    code="noyau",
    nom="Noyau",
    niveau=0,
    permissions=(Permission("audit.voir", "Consulter le journal", {Role.PROPRIETAIRE}),),
)
