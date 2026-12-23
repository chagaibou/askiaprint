import { projeterVentes } from "@/modules/ventes/donnees";
import type { Schemas } from "@/noyau/api/client";
import type { FicheLocale, OperationLocale } from "@/noyau/local/base";
import { projeterFiches } from "@/noyau/local/projection";

type Article = Schemas["ArticleAvecNiveaux"];
export type Composition = Schemas["Composition"];
export type LigneComposition = Composition["lignes"][number];
export type Saisie = Schemas["Saisie"];
export type Nature = Saisie["nature"];
export type SaisieAffichee = Saisie & { enAttente: boolean };

export interface ArticleAffiche {
  id: string;
  nom: string;
  feuilles_par_rame: number;
  /** En feuilles : à ce niveau, le papier est « Bientôt fini ». */
  seuil: number | null;
  actif: boolean;
  version: number;
  enAttente: boolean;
  /** Négatif : on a vendu plus que le papier connu, il faut compter. */
  feuilles: number;
  /** Le dernier comptage. `null` : jamais compté. */
  compte_le: string | null;
}

export interface Stock {
  articles: ArticleAffiche[];
  /** Par prestation. Absente : pas encore réglée. Sans ligne : n'utilise pas de papier. */
  compositions: Map<string, Composition>;
  saisies: SaisieAffichee[];
}

export const NATURES: Record<Nature, string> = {
  achat: "Achat",
  perte: "Papier gâché",
  usage_interne: "Usage interne",
  comptage: "Comptage",
};

/** Arrondi vers le haut, comme le serveur : 5 pages en recto verso prennent 3 feuilles. */
export const feuillesPour = (quantite: number, { feuilles, pour }: Pick<LigneComposition, "feuilles" | "pour">) =>
  Math.ceil((quantite * feuilles) / (pour ?? 1));

const parDate = (a: { cree_le: string }, b: { cree_le: string }) => Date.parse(b.cree_le) - Date.parse(a.cree_le);

/**
 * Le stock du serveur, plus ce qui a été vendu et saisi ici et qu'il n'a pas encore compté.
 * Même règle que `niveaux.py` : on part du dernier comptage, et seul ce qui s'est passé
 * après lui change le niveau.
 */
export function projeterStock(
  fiches: { articles: FicheLocale[]; compositions: FicheLocale[]; saisies: FicheLocale[]; ventes: FicheLocale[] },
  operations: OperationLocale[],
  auteur: string,
  boutique: string,
): Stock {
  const niveaux = new Map(
    fiches.articles.map(({ id, donnees }) => [
      id,
      (donnees as unknown as Article).niveaux.find(({ boutique_id }) => boutique_id === boutique),
    ]),
  );
  const articles = new Map(
    projeterFiches<Omit<Article, "niveaux">>(fiches.articles, operations, {
      creer: "article.creer",
      modifier: "article.modifier",
    }).map(({ id, nom, feuilles_par_rame, seuil, actif, version, enAttente }) => {
      const niveau = niveaux.get(id);
      const article: ArticleAffiche = {
        id,
        nom,
        feuilles_par_rame: feuilles_par_rame ?? 500,
        seuil: seuil ?? null,
        actif: actif ?? true,
        version,
        enAttente,
        feuilles: niveau?.feuilles ?? 0,
        compte_le: niveau?.compte_le ?? null,
      };
      return [id, article];
    }),
  );
  const compositions = new Map(
    projeterFiches<Composition>(fiches.compositions, operations, {
      creer: "",
      modifier: "composition.definir",
    }).map((composition) => [composition.id, composition]),
  );
  const saisies = new Map<string, SaisieAffichee>(
    fiches.saisies.map(({ id, donnees }) => [id, { ...(donnees as unknown as Saisie), enAttente: false }]),
  );
  const ventes = new Map(
    projeterVentes(fiches.ventes, operations, auteur, new Map()).map((vente) => [vente.id, vente]),
  );

  function bouger(article_id: string, quantite: number, le: string) {
    const article = articles.get(article_id);
    if (!article || (article.compte_le && Date.parse(le) < Date.parse(article.compte_le))) return;
    articles.set(article_id, { ...article, feuilles: article.feuilles + quantite });
  }

  function ajouter(saisie: Pick<Saisie, "id" | "boutique_id" | "article_id" | "nature" | "quantite" | "cree_le"> & Partial<Saisie>, enAttente: boolean) {
    saisies.set(saisie.id, {
      designation: articles.get(saisie.article_id)?.nom ?? "Papier",
      motif: "",
      montant: null,
      fournisseur: "",
      origine: "",
      attendu: null,
      premier: false,
      ...saisie,
      par: auteur,
      annulation: null,
      enAttente,
    });
  }

  for (const { type, donnees, statut, cree_le } of operations) {
    if (statut === "refusee") continue;
    const enAttente = statut === "en_attente";

    if (type === "vente.creer" || type === "vente.annuler") {
      const vente = ventes.get(donnees.id as string);
      if (!vente || vente.boutique_id !== boutique) continue;
      const signe = type === "vente.creer" ? -1 : 1;
      for (const { prestation_id, quantite } of vente.lignes) {
        for (const ligne of compositions.get(prestation_id)?.lignes ?? []) {
          // Annuler efface la sortie au moment de la vente, pas maintenant.
          bouger(ligne.article_id, signe * feuillesPour(quantite, ligne), vente.cree_le);
        }
      }
    }
    if (type === "achat.creer") {
      const { depense, ...saisie } = donnees as unknown as Schemas["AchatCreerRequest"];
      if (saisies.has(saisie.id)) continue;
      ajouter({ ...saisie, nature: "achat", origine: depense?.origine ?? "", cree_le }, enAttente);
      bouger(saisie.article_id, saisie.quantite, cree_le);
    }
    if (type === "stock.sortir") {
      const saisie = donnees as unknown as Schemas["SortieCreerRequest"];
      if (saisies.has(saisie.id)) continue;
      ajouter({ ...saisie, cree_le }, enAttente);
      bouger(saisie.article_id, -saisie.quantite, cree_le);
    }
    if (type === "stock.compter") {
      const saisie = donnees as unknown as Schemas["ComptageCreerRequest"];
      const article = articles.get(saisie.article_id);
      if (saisies.has(saisie.id) || !article) continue;
      const dernier = !article.compte_le || Date.parse(article.compte_le) <= Date.parse(cree_le);
      ajouter(
        {
          ...saisie,
          nature: "comptage",
          // Un comptage plus récent, fait ailleurs, est déjà arrivé : seul le serveur sait calculer.
          attendu: dernier ? article.feuilles : null,
          premier: !article.compte_le,
          cree_le,
        },
        enAttente,
      );
      if (dernier) articles.set(article.id, { ...article, feuilles: saisie.quantite, compte_le: cree_le });
    }
    if (type === "stock.annuler") {
      const { id, motif } = donnees as unknown as Schemas["SaisieAnnulerRequest"];
      const saisie = saisies.get(id);
      if (!saisie || saisie.annulation) continue;
      saisies.set(id, { ...saisie, annulation: { motif, par: auteur, cree_le }, enAttente });
      if (saisie.nature === "comptage") {
        const article = articles.get(saisie.article_id);
        if (article?.compte_le && Date.parse(article.compte_le) === Date.parse(saisie.cree_le)) {
          // L'écart que ce comptage avait ajouté s'en va avec lui.
          const ecart = saisie.quantite - (saisie.attendu ?? saisie.quantite);
          articles.set(article.id, { ...article, feuilles: article.feuilles - ecart });
        }
      } else bouger(saisie.article_id, saisie.nature === "achat" ? -saisie.quantite : saisie.quantite, saisie.cree_le);
    }
  }

  return {
    articles: [...articles.values()].sort(
      (a, b) => Number(b.actif) - Number(a.actif) || a.nom.localeCompare(b.nom, "fr"),
    ),
    compositions,
    saisies: [...saisies.values()].sort(parDate),
  };
}

export type EtatStock = "a_compter" | "bas" | "bon";

export function etatStock({ feuilles, seuil, compte_le }: ArticleAffiche): EtatStock {
  if (feuilles < 0 || !compte_le) return "a_compter";
  return seuil !== null && feuilles <= seuil ? "bas" : "bon";
}

/** Négatif : il manque du papier. `null` : rien à comparer. */
export function ecartComptage({ nature, quantite, attendu, premier }: Saisie): number | null {
  return nature !== "comptage" || premier || attendu === null ? null : quantite - attendu;
}

/** « 6 rames et 120 feuilles ». */
export function formaterFeuilles(feuilles: number, parRame: number): string {
  const total = Math.abs(feuilles);
  const [rames, reste] = parRame > 1 ? [Math.floor(total / parRame), total % parRame] : [0, total];
  const ecrire = (nombre: number, mot: string) => `${nombre.toLocaleString("fr-FR")} ${mot}${nombre > 1 ? "s" : ""}`;
  const morceaux = [rames > 0 && ecrire(rames, "rame"), (reste > 0 || rames === 0) && ecrire(reste, "feuille")];
  return `${feuilles < 0 ? "-" : ""}${morceaux.filter(Boolean).join(" et ")}`;
}

/** « Stock juste », « Manque 30 feuilles » ou « 1 rame en trop ». */
export function decrireEcart(ecart: number, parRame: number): string {
  if (ecart === 0) return "Stock juste";
  const quantite = formaterFeuilles(Math.abs(ecart), parRame);
  return ecart < 0 ? `Manque ${quantite}` : `${quantite} en trop`;
}

/** « A4 80 g : 1 feuille pour 2 ». */
export function decrireComposition(composition: Composition | undefined, articles: ArticleAffiche[]): string {
  if (!composition) return "Papier pas encore réglé";
  if (composition.lignes.length === 0) return "Sans papier";
  return composition.lignes
    .map(({ article_id, feuilles, pour }) => {
      const nom = articles.find(({ id }) => id === article_id)?.nom ?? "Papier";
      const quantite = `${feuilles} feuille${feuilles > 1 ? "s" : ""}`;
      return `${nom} : ${quantite}${(pour ?? 1) > 1 ? ` pour ${pour}` : ""}`;
    })
    .join(", ");
}
