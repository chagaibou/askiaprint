import { api, HorsLigne, type Schemas, SessionExpiree } from "./api/client";

type ErreurApplication = Schemas["ErreurApplicationRequest"];

const CLE = "askiaprint.erreurs";
const GARDEES_MAX = 10;

// Une panne qui revient toutes les 30 secondes n'est signalée qu'une fois par ouverture de page.
const dejaSignalees = new Set<string>();

function lire(): ErreurApplication[] {
  try {
    return JSON.parse(localStorage.getItem(CLE) ?? "[]") as ErreurApplication[];
  } catch {
    return [];
  }
}

function garder(erreurs: ErreurApplication[]): void {
  try {
    localStorage.setItem(CLE, JSON.stringify(erreurs));
  } catch {
    // Stockage plein ou interdit : signaler une erreur ne doit jamais en provoquer une autre.
  }
}

/** Note une erreur imprévue sur l'appareil, puis l'envoie dès que le serveur répond. */
export function signaler(erreur: unknown): void {
  // Le réseau coupé et la session expirée sont prévus : l'écran le dit déjà.
  if (erreur instanceof HorsLigne || erreur instanceof SessionExpiree) return;
  const { name, message, stack = "" } = erreur instanceof Error ? erreur : new Error(String(erreur));
  const ecran = window.location.pathname.slice(0, 200);
  const empreinte = `${ecran} ${name} ${message}`;
  if (dejaSignalees.has(empreinte)) return;
  dejaSignalees.add(empreinte);

  const fiche = {
    nom: name.slice(0, 100) || "Error",
    message: message.slice(0, 500),
    pile: stack.slice(0, 5000),
    ecran,
    survenue_le: new Date().toISOString(),
  };
  garder([...lire(), fiche].slice(-GARDEES_MAX));
  void envoyerErreurs();
}

/** Vide la file des erreurs. Un seul onglet le fait à la fois. */
export async function envoyerErreurs(): Promise<void> {
  if (lire().length === 0) return;
  try {
    await navigator.locks.request("askiaprint.erreurs", async () => {
      for (let suivante = lire()[0]; suivante; suivante = lire()[0]) {
        const { response } = await api.POST("/api/v1/erreurs", { body: suivante });
        // Une fiche invalide (400) ne passera jamais : on l'oublie. Le reste attendra.
        if (!response.ok && response.status !== 400) return;
        const { survenue_le } = suivante;
        garder(lire().filter((fiche) => fiche.survenue_le !== survenue_le));
      }
    });
  } catch {
    // Hors ligne : la prochaine synchronisation réessaiera.
  }
}
