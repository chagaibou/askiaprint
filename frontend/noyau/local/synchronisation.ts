import { api, HorsLigne, type Schemas, SessionExpiree } from "../api/client";
import type { BaseLocale } from "./base";

const TAILLE_LOT = 50;

export interface Identite {
  utilisateurId: string;
  appareilId: string;
  role: string;
}

function verifier<T>(reponse: { data?: T; response: Response }): T {
  if (reponse.data !== undefined) return reponse.data;
  if (reponse.response.status === 401 || reponse.response.status === 403) {
    throw new SessionExpiree("Reconnecte-toi pour envoyer tes saisies.");
  }
  throw new Error(`Le serveur a répondu ${reponse.response.status}.`);
}

/** Envoie les saisies en attente, puis reçoit les fiches modifiées ailleurs. */
export async function synchroniser(base: BaseLocale, identite: Identite): Promise<void> {
  await enregistrerAppareil(base, identite.appareilId);
  await envoyer(base, identite);
  await recevoir(base, identite.role);
}

async function enregistrerAppareil(base: BaseLocale, id: string): Promise<void> {
  if ((await base.meta.get("appareil"))?.valeur) return;
  const nom = navigator.userAgent.slice(0, 120);
  const appareil = verifier(await api.POST("/api/v1/appareils", { body: { id, nom } }));
  await base.meta.put({ cle: "appareil", valeur: appareil.code });
}

async function envoyer(base: BaseLocale, identite: Identite): Promise<void> {
  for (;;) {
    const enAttente = await base.operations.where("statut").equals("en_attente").sortBy("ordre");
    const lot = enAttente.slice(0, TAILLE_LOT);
    if (lot.length === 0) return;

    const { resultats } = verifier(
      await api.POST("/api/v1/synchronisation/operations", {
        body: {
          appareil_id: identite.appareilId,
          utilisateur_id: identite.utilisateurId,
          operations: lot.map(({ id, type, version, donnees, cree_le }) => ({
            id,
            type,
            version,
            donnees: donnees as Schemas["DonneesOperationRequest"],
            cree_le,
          })),
        },
      }),
    );
    await base.transaction("rw", base.operations, async () => {
      for (const { id, statut, motif } of resultats) {
        await base.operations.where("id").equals(id).modify({ statut, motif });
      }
    });
    // Le serveur s'est arrêté sur une panne : on garde la suite, dans l'ordre.
    if (resultats.length < lot.length) throw new Error("Le serveur n'a pas pu tout enregistrer.");
  }
}

async function recevoir(base: BaseLocale, role: string): Promise<void> {
  // Une même fiche contient plus ou moins de choses selon le rôle : on repart de zéro.
  const autreRole = (await base.meta.get("role"))?.valeur !== role;
  const curseur = autreRole ? undefined : ((await base.meta.get("curseur"))?.valeur as string | undefined);
  const connus = ((await base.meta.get("jeux"))?.valeur ?? []) as string[];
  // Déjà acceptées avant la demande : leurs fiches sont forcément dans la réponse.
  const confirmees = await base.operations.where("statut").equals("appliquee").primaryKeys();

  const lire = async (depuis?: string) =>
    verifier(
      await api.GET("/api/v1/synchronisation/references", {
        params: { query: depuis ? { depuis } : {} },
      }),
    );
  let references = await lire(curseur);
  if (curseur && Object.keys(references.jeux).some((jeu) => !connus.includes(jeu))) {
    // Un module vient d'être allumé : il faut tout son contenu, pas seulement les nouveautés.
    references = await lire();
  }

  await base.transaction("rw", base.fiches, base.operations, base.meta, async () => {
    if (autreRole) await base.fiches.clear();
    for (const [jeu, fiches] of Object.entries(references.jeux)) {
      await base.fiches.bulkPut(
        fiches.map((donnees) => ({ jeu, id: String(donnees.id), donnees: donnees as { id: string } })),
      );
    }
    // Un changement de rôle retire des fiches : elles ne doivent pas rester sur l'appareil.
    const retires = connus.filter((jeu) => !(jeu in references.jeux));
    await base.fiches.where("jeu").anyOf(retires).delete();
    await base.fiches.where("donnees.expire_le").below(references.curseur).delete();
    await base.operations.bulkDelete(confirmees);
    await base.meta.bulkPut([
      { cle: "role", valeur: role },
      { cle: "curseur", valeur: references.curseur },
      { cle: "jeux", valeur: Object.keys(references.jeux) },
    ]);
  });
}

export type EtatSynchronisation = "a_jour" | "en_cours" | "hors_ligne" | "session_expiree" | "erreur";

export function etatApresErreur(erreur: unknown): EtatSynchronisation {
  if (erreur instanceof HorsLigne) return "hors_ligne";
  if (erreur instanceof SessionExpiree) return "session_expiree";
  return "erreur";
}
