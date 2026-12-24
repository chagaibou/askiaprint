import Dexie, { type Table } from "dexie";
import type { Schemas } from "../api/client";

/**
 * Une écriture faite sur cet appareil.
 * - en_attente : pas encore reçue par le serveur
 * - appliquee : acceptée, sa fiche à jour arrive avec les prochaines références
 * - refusee : à corriger ou à retirer par la personne, jamais effacée en silence
 */
export interface OperationLocale {
  ordre?: number;
  id: string;
  type: string;
  version: number;
  donnees: Record<string, unknown>;
  cree_le: string;
  statut: "en_attente" | "appliquee" | "refusee";
  motif?: string;
}

/**
 * Une fiche venue du serveur, rangée par jeu (« clients », « ventes »...). Si le serveur
 * lui donne une date `expire_le`, l'appareil l'oublie ensuite pour ne pas se remplir.
 */
export interface FicheLocale {
  jeu: string;
  id: string;
  donnees: { id: string } & Record<string, unknown>;
}

/**
 * Tables génériques : un nouveau module y range ses données sans changer la structure
 * de la base installée sur les téléphones.
 */
export class BaseLocale extends Dexie {
  operations!: Table<OperationLocale, number>;
  fiches!: Table<FicheLocale, [string, string]>;
  meta!: Table<{ cle: string; valeur: unknown }, string>;

  constructor(nom: string) {
    super(nom);
    this.version(1).stores({
      operations: "++ordre, &id, statut",
      fiches: "[jeu+id], jeu",
      meta: "cle",
    });
    // Retrouve les fiches à oublier (voir `expire_le`) sans parcourir toutes les autres.
    this.version(2).stores({ fiches: "[jeu+id], jeu, donnees.expire_le" });
    // Les ventes déjà reçues ont maintenant un numéro : on redemande toutes les fiches.
    this.version(3).upgrade((transaction) => transaction.table("meta").delete("curseur"));
  }
}

/** Une base par personne : sur un appareil partagé, rien ne se mélange. */
export function ouvrirBase(moi: Schemas["Moi"]): BaseLocale {
  return new BaseLocale(`askiaprint-${moi.organisation.id}-${moi.id}`);
}

/** Seule façon d'écrire, en ligne comme hors ligne. */
export async function enregistrerOperation(
  base: BaseLocale,
  type: string,
  donnees: Record<string, unknown>,
  version = 1,
): Promise<void> {
  await base.operations.add({
    id: crypto.randomUUID(),
    type,
    version,
    donnees,
    cree_le: new Date().toISOString(),
    statut: "en_attente",
  });
}
