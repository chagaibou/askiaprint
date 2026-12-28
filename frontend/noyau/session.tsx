"use client";

import { useRouter } from "next/navigation";
import { createContext, type ReactNode, use, useCallback, useEffect, useMemo, useState } from "react";
import { api, type Schemas } from "./api/client";
import { type BaseLocale, enregistrerOperation, ouvrirBase } from "./local/base";
import { type EtatSynchronisation, etatApresErreur, synchroniser } from "./local/synchronisation";
import type { ManifesteModule } from "./modules";

export type Moi = Schemas["Moi"];

const CLE_MOI = "askiaprint.moi";
const INTERVALLE = 30_000;

export function memoriserMoi(moi: Moi | null): void {
  if (moi) localStorage.setItem(CLE_MOI, JSON.stringify(moi));
  else localStorage.removeItem(CLE_MOI);
}

function lireMoi(): Moi | null {
  const texte = localStorage.getItem(CLE_MOI);
  return texte ? (JSON.parse(texte) as Moi) : null;
}

/** L'identifiant de l'appareil est créé ici, une fois par imprimerie. */
function identifiantAppareil(organisationId: string): string {
  const cle = `askiaprint.appareil.${organisationId}`;
  const id = localStorage.getItem(cle) ?? crypto.randomUUID();
  localStorage.setItem(cle, id);
  return id;
}

/**
 * Le rang du prochain reçu fait sur cet appareil. Il est rangé à côté de l'identifiant de
 * l'appareil : ils sont partagés par toutes les personnes, et s'effacent ensemble.
 */
function prochainNumeroDeRecu(organisationId: string): Promise<number> {
  const cle = `askiaprint.recus.${organisationId}`;
  // Deux onglets ne doivent pas prendre le même numéro.
  return navigator.locks.request(cle, () => {
    const numero = Number(localStorage.getItem(cle) ?? 0) + 1;
    localStorage.setItem(cle, String(numero));
    return numero;
  });
}

interface Session {
  moi: Moi;
  base: BaseLocale;
  modules: ManifesteModule[];
  etat: EtatSynchronisation;
  peut: (permission?: string) => boolean;
  ecrire: (type: string, donnees: Record<string, unknown>) => Promise<void>;
  prochainNumero: () => Promise<number>;
  synchroniserMaintenant: () => Promise<void>;
  /** Après un changement de son propre compte. */
  actualiserMoi: (moi: Moi) => void;
  seDeconnecter: () => Promise<void>;
}

const ContexteSession = createContext<Session | null>(null);

export function useSession(): Session {
  const session = use(ContexteSession);
  if (!session) throw new Error("useSession doit être utilisé dans SessionProvider.");
  return session;
}

export function SessionProvider({ modules, children }: { modules: ManifesteModule[]; children: ReactNode }) {
  const router = useRouter();
  const [moi, setMoi] = useState<Moi | null>(null);
  const [etat, setEtat] = useState<EtatSynchronisation>("en_cours");
  // Dépendre de la personne, pas de l'objet : relire le profil ne rouvre pas la base.
  const cleBase = moi && `${moi.organisation.id}/${moi.id}`;
  const [base, setBase] = useState<BaseLocale | null>(null);

  // Le profil gardé sur l'appareil permet d'ouvrir l'application sans connexion.
  useEffect(() => {
    let actif = true;
    const garde = lireMoi();
    // Le stockage local n'existe pas au rendu serveur : on ne peut le lire qu'ici.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (garde) setMoi(garde);
    api.GET("/api/v1/moi").then(
      ({ data, response }) => {
        if (!actif) return;
        if (data) {
          memoriserMoi(data);
          setMoi(data);
        } else if (response.status === 401 || response.status === 403) {
          memoriserMoi(null);
          router.replace("/connexion");
        }
      },
      () => {
        if (actif && !garde) router.replace("/connexion");
      },
    );
    return () => {
      actif = false;
    };
  }, [router]);

  useEffect(() => {
    const garde = lireMoi();
    if (!cleBase || !garde) return;
    const ouverte = ouvrirBase(garde);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setBase(ouverte);
    return () => ouverte.close();
  }, [cleBase]);

  const utilisateurId = moi?.id;
  const organisationId = moi?.organisation.id;
  const role = moi?.role;
  const provisoire = moi?.mot_de_passe_provisoire;

  const synchroniserMaintenant = useCallback(async () => {
    // Le serveur refuse tout échange tant que le mot de passe provisoire n'est pas remplacé.
    if (!base || !utilisateurId || !organisationId || !role || provisoire) return;
    // Un seul onglet synchronise à la fois.
    await navigator.locks.request(`sync-${base.name}`, async () => {
      setEtat("en_cours");
      try {
        await synchroniser(base, { utilisateurId, appareilId: identifiantAppareil(organisationId), role });
        setEtat("a_jour");
      } catch (erreur) {
        const suite = etatApresErreur(erreur);
        if (suite === "erreur") console.error(erreur);
        setEtat(suite);
      }
    });
  }, [base, utilisateurId, organisationId, role, provisoire]);

  useEffect(() => {
    const lancer = () => void synchroniserMaintenant();
    const auRetour = () => document.visibilityState === "visible" && lancer();
    const horsLigne = () => setEtat("hors_ligne");
    lancer();
    const minuterie = setInterval(auRetour, INTERVALLE);
    window.addEventListener("online", lancer);
    window.addEventListener("offline", horsLigne);
    document.addEventListener("visibilitychange", auRetour);
    return () => {
      clearInterval(minuterie);
      window.removeEventListener("online", lancer);
      window.removeEventListener("offline", horsLigne);
      document.removeEventListener("visibilitychange", auRetour);
    };
  }, [synchroniserMaintenant]);

  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(console.error);
    }
  }, []);

  const session = useMemo<Session | null>(() => {
    if (!moi || !base) return null;
    return {
      moi,
      base,
      modules: modules.filter((m) => m.code === "noyau" || moi.modules.includes(m.code)),
      etat,
      peut: (permission) => !permission || moi.permissions.includes(permission),
      ecrire: async (type, donnees) => {
        await enregistrerOperation(base, type, donnees);
        void synchroniserMaintenant();
      },
      prochainNumero: () => prochainNumeroDeRecu(moi.organisation.id),
      synchroniserMaintenant,
      actualiserMoi: (nouveau) => {
        memoriserMoi(nouveau);
        setMoi(nouveau);
      },
      seDeconnecter: async () => {
        await api.POST("/api/v1/deconnexion");
        memoriserMoi(null);
        router.replace("/connexion");
      },
    };
  }, [moi, base, modules, etat, synchroniserMaintenant, router]);

  if (!session) return <p className="p-6 text-texte-secondaire">Ouverture d’AskiaPrint…</p>;
  return <ContexteSession value={session}>{children}</ContexteSession>;
}
