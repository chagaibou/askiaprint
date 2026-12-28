import "fake-indexeddb/auto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { HorsLigne, SessionExpiree } from "@/noyau/api/client";
import { BaseLocale, enregistrerOperation } from "@/noyau/local/base";
import { synchroniser } from "@/noyau/local/synchronisation";

interface OperationEnvoyee {
  id: string;
  donnees: { nom: string };
}

const identite = { utilisateurId: "u", appareilId: "a", role: "gerant" };
let base: BaseLocale;
let recues: OperationEnvoyee[][];
let serveur: {
  appliquer: (operations: OperationEnvoyee[]) => Response;
  jeux: Record<string, unknown[]>;
  demandes: (string | null)[];
};

const json = (corps: unknown, status = 200) => Response.json(corps, { status });
const accepter = (operations: OperationEnvoyee[]) =>
  json({ resultats: operations.map(({ id }) => ({ id, statut: "appliquee", motif: "" })) });

beforeEach(() => {
  base = new BaseLocale(crypto.randomUUID());
  recues = [];
  serveur = { appliquer: accepter, jeux: { clients: [] }, demandes: [] };
  vi.stubGlobal("document", { cookie: "csrftoken=x" });
  vi.stubGlobal("fetch", async (requete: Request) => {
    const url = new URL(requete.url);
    if (url.pathname.endsWith("/appareils")) return json({ id: "a", nom: "", code: "T1" });
    if (url.pathname.endsWith("/references")) {
      serveur.demandes.push(url.searchParams.get("depuis"));
      return json({ curseur: "2026-12-23T10:00:00Z", jeux: serveur.jeux });
    }
    const { operations } = await requete.json();
    recues.push(operations);
    return serveur.appliquer(operations);
  });
});
afterEach(() => vi.unstubAllGlobals());

const ajouter = (nom: string) => enregistrerOperation(base, "client.creer", { nom });
const statuts = async () => (await base.operations.orderBy("ordre").toArray()).map((o) => o.statut);

it("envoie dans l'ordre de saisie puis vide la file", async () => {
  for (const nom of ["un", "deux", "trois"]) await ajouter(nom);
  serveur.jeux.clients = [{ id: "1", nom: "un" }];
  await synchroniser(base, identite);
  expect(recues[0].map((o) => o.donnees.nom)).toEqual(["un", "deux", "trois"]);
  expect(await base.operations.count()).toBe(0);
  expect((await base.fiches.get(["clients", "1"]))?.donnees.nom).toBe("un");
});

it("garde une saisie refusée avec son motif", async () => {
  await ajouter("x");
  serveur.appliquer = ([{ id }]) => json({ resultats: [{ id, statut: "refusee", motif: "Déjà pris." }] });
  await synchroniser(base, identite);
  expect(await base.operations.toArray()).toMatchObject([{ statut: "refusee", motif: "Déjà pris." }]);
});

it("ne perd rien quand le réseau tombe, et renvoie les mêmes identifiants", async () => {
  await ajouter("x");
  serveur.appliquer = () => {
    throw new TypeError("réseau coupé");
  };
  await expect(synchroniser(base, identite)).rejects.toBeInstanceOf(HorsLigne);
  expect(await statuts()).toEqual(["en_attente"]);

  serveur.appliquer = accepter;
  await synchroniser(base, identite);
  expect(recues[1][0].id).toBe(recues[0][0].id);
});

it("garde la suite quand le serveur s'arrête au milieu du lot", async () => {
  await ajouter("bon");
  await ajouter("panne");
  serveur.appliquer = (operations) => accepter(operations.slice(0, 1));
  await expect(synchroniser(base, identite)).rejects.toThrow();
  expect(await statuts()).toEqual(["appliquee", "en_attente"]);
});

it("garde les saisies quand la session a expiré", async () => {
  await ajouter("x");
  serveur.appliquer = () => json({}, 403);
  await expect(synchroniser(base, identite)).rejects.toBeInstanceOf(SessionExpiree);
  expect(await statuts()).toEqual(["en_attente"]);
});

it("relit tout quand un nouveau module apporte ses fiches", async () => {
  await synchroniser(base, identite);
  serveur.jeux = { clients: [], articles: [{ id: "a4" }] };
  await synchroniser(base, identite);
  expect(serveur.demandes).toEqual([null, "2026-12-23T10:00:00Z", null]);
  expect(await base.fiches.where("jeu").equals("articles").count()).toBe(1);
});

it("oublie les fiches expirées et garde les autres", async () => {
  serveur.jeux = {
    clients: [{ id: "c" }],
    ventes: [
      { id: "ancienne", expire_le: "2026-12-20T10:00:00+00:00" },
      { id: "recente", expire_le: "2026-12-29T10:00:00+00:00" },
    ],
  };
  await synchroniser(base, identite);
  expect((await base.fiches.toArray()).map((fiche) => fiche.id).sort()).toEqual(["c", "recente"]);
});

it("oublie les fiches qu'un nouveau rôle ne doit plus voir", async () => {
  serveur.jeux = { ventes: [{ id: "v" }], depenses: [{ id: "d" }] };
  await synchroniser(base, identite);
  serveur.jeux = { ventes: [] };
  await synchroniser(base, identite);
  expect((await base.fiches.toArray()).map((fiche) => fiche.id)).toEqual(["v"]);
});

it("relit tout quand le rôle change, sans garder l'ancienne version des fiches", async () => {
  serveur.jeux = { caisses: [{ id: "c", lignes: ["attendu"] }, { id: "ancienne" }] };
  await synchroniser(base, identite);
  serveur.jeux = { caisses: [{ id: "c", lignes: [] }] };
  await synchroniser(base, { ...identite, role: "vendeur" });
  expect(serveur.demandes).toEqual([null, null]);
  expect((await base.fiches.toArray()).map((fiche) => fiche.donnees)).toEqual([{ id: "c", lignes: [] }]);
});
