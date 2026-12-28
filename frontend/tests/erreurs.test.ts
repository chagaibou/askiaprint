import { beforeEach, expect, it, vi } from "vitest";

let recues: { nom: string; message: string; ecran: string }[];
let repondre: () => Response;
let signaler: (erreur: unknown) => void;
let envoyerErreurs: () => Promise<void>;

const enAttente = () => JSON.parse(localStorage.getItem("askiaprint.erreurs") ?? "[]").length;

beforeEach(async () => {
  recues = [];
  repondre = () => new Response(null, { status: 204 });
  const stockage = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (cle: string) => stockage.get(cle) ?? null,
    setItem: (cle: string, valeur: string) => stockage.set(cle, valeur),
  });
  vi.stubGlobal("window", { location: { pathname: "/caisse", origin: "http://localhost" } });
  vi.stubGlobal("document", { cookie: "csrftoken=x" });
  vi.stubGlobal("navigator", { locks: { request: (_: string, f: () => unknown) => f() } });
  vi.stubGlobal("fetch", async (requete: Request) => {
    const reponse = repondre();
    if (reponse.ok) recues.push(await requete.json());
    return reponse;
  });
  // Une page fraîche : la liste des erreurs déjà signalées repart de zéro.
  vi.resetModules();
  ({ signaler, envoyerErreurs } = await import("@/noyau/erreurs"));
});

it("envoie une erreur avec son écran, une seule fois par page", async () => {
  signaler(new TypeError("x est indéfini"));
  signaler(new TypeError("x est indéfini"));
  await vi.waitFor(() => expect(enAttente()).toBe(0));
  expect(recues).toMatchObject([{ nom: "TypeError", message: "x est indéfini", ecran: "/caisse" }]);
});

it("garde l'erreur hors ligne et l'envoie au retour du réseau", async () => {
  repondre = () => {
    throw new TypeError("Failed to fetch");
  };
  signaler(new Error("panne"));
  await envoyerErreurs();
  expect(enAttente()).toBe(1);

  repondre = () => new Response(null, { status: 204 });
  await envoyerErreurs();
  expect(enAttente()).toBe(0);
  expect(recues).toHaveLength(1);
});

it("oublie une fiche refusée, mais garde celle d'une session expirée", async () => {
  repondre = () => Response.json({}, { status: 403 });
  signaler(new Error("panne"));
  await envoyerErreurs();
  expect(enAttente()).toBe(1);
  repondre = () => Response.json({}, { status: 400 });
  await envoyerErreurs();
  expect(enAttente()).toBe(0);
});

it("ne signale pas une coupure de réseau", async () => {
  const { HorsLigne } = await import("@/noyau/api/client");
  signaler(new HorsLigne("Pas de réponse du serveur."));
  expect(enAttente()).toBe(0);
});
