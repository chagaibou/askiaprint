import createClient from "openapi-fetch";
import type { components, paths } from "./schema";

export type Schemas = components["schemas"];

/** Le réseau est coupé ou le serveur ne répond pas : on réessaiera. */
export class HorsLigne extends Error {}

/** La personne doit se reconnecter. Ses saisies restent sur l'appareil. */
export class SessionExpiree extends Error {}

const DELAI_MAX = 20_000;

function lireCookie(nom: string): string | undefined {
  return document.cookie
    .split("; ")
    .find((ligne) => ligne.startsWith(`${nom}=`))
    ?.slice(nom.length + 1);
}

export const api = createClient<paths>({
  baseUrl: typeof window === "undefined" ? "http://localhost" : window.location.origin,
  fetch: async (requete) => {
    let reponse: Response;
    try {
      reponse = await fetch(requete, { signal: AbortSignal.timeout(DELAI_MAX) });
    } catch (cause) {
      throw new HorsLigne("Pas de réponse du serveur.", { cause });
    }
    // Caddy répond 502 à 504 pendant un redémarrage du serveur.
    if (reponse.status >= 502 && reponse.status <= 504) {
      throw new HorsLigne("Le serveur est momentanément indisponible.");
    }
    return reponse;
  },
});

/** Les messages d'une saisie refusée : `{ champ: ["motif"] }` ou `{ detail: "motif" }`. */
export function lireErreurs(erreur: unknown): string {
  const motifs = Object.values((erreur ?? {}) as Record<string, string | string[]>).flat();
  return motifs.filter((motif) => typeof motif === "string").join(" ") || "Le serveur n’a pas pu répondre. Réessaie.";
}

api.use({
  onRequest({ request }) {
    if (request.method !== "GET") {
      request.headers.set("X-CSRFToken", lireCookie("csrftoken") ?? "");
    }
    return request;
  },
});
