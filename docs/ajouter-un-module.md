# Ajouter un module

Le module Clients sert de modèle. Exemple avec le module Stock.

## Côté serveur

1. Créer `backend/modules/stock/` sur le modèle de `modules/clients/` :
   - `models.py` : hériter de `ModeleTrace` (un mouvement, qu'on ne modifie jamais) ou de `FicheModifiable` (un article, qu'on corrige).
   - `operations.py` : une fonction par écriture. Elle modifie la base, publie son événement et renvoie un `Resultat`. Le noyau remplit le journal.
   - `services.py` : ce que les autres modules ont le droit d'appeler.
   - `manifeste.py` : la carte d'identité du module, avec ses permissions, opérations, événements et abonnements.
2. Ajouter `"modules.stock"` à `MODULES_METIER` dans `askiaprint/settings.py`.
3. Créer la migration, puis y appeler `activer_rls("stock_article")` pour chaque table. Un test échoue en cas d'oubli.
4. Déclarer le module dans les règles d'import de `pyproject.toml`.
5. L'allumer pour une imprimerie : `python manage.py activer_module stock --organisation <id>`. Le module relit alors l'historique des événements qui le concernent.

### Garder peu de choses sur le téléphone

Une fiche envoyée aux appareils avec une date `expire_le` y est oubliée après cette date. Ventes s'en sert pour ne garder qu'une semaine (`modules/ventes/services.py`).

### Écouter un événement

```python
def sortir_le_papier(evenement):
    ...

Abonne("stock.sortir_le_papier", "vente.validee", sortir_le_papier)            # tout de suite
Abonne("marges.calculer", "vente.validee", calculer_la_marge, differe=True)    # en arrière-plan
```

Immédiat : si le stock refuse, la vente est annulée avec lui. Différé : la vente est déjà enregistrée, le calcul suit.

`backend/tests/module_demo/` montre un module « V2 » complet qui réagit à `client.cree` sans qu'une ligne de Clients ait changé.

## Côté application

1. Créer `frontend/modules/stock/` avec ses écrans et son `manifeste.ts`.
2. L'ajouter à la liste de `frontend/modules/index.ts`.

Le menu, les adresses, les tuiles d'accueil et le mode hors ligne suivent tout seuls.

## Les règles à ne pas enfreindre

- Un module n'importe jamais les tables d'un autre, ni un module plus récent que lui.
- Toute écriture métier passe par une opération.
- Une opération qui cite un autre objet (`client_id`) doit le chercher avec le service du module concerné : une clé étrangère seule ne vérifie pas qu'il appartient à la même imprimerie.
- Un module qui fait naître une dépense la demande à Dépenses (`noter_depense`) au lieu d'écrire la sienne : l'argent n'est compté qu'une fois. L'opération porte alors un champ `depense`, que l'appareil sait lire hors ligne (`lireOperation`).
- Les montants sont des entiers en FCFA.
- Une vente, une caisse ou un mouvement de stock porte toujours sa boutique.
- On n'efface pas une opération validée, on ajoute une contre-opération.
- On ajoute des champs aux événements et à l'API publiés, on n'en retire pas.
