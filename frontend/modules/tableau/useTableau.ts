import { useEffect, useState } from "react";
import { api, HorsLigne } from "@/noyau/api/client";
import { useSession } from "@/noyau/session";
import type { Periode, Tableau } from "./donnees";

interface Lecture {
  periode: Periode;
  tableau: Tableau;
  /** L'heure de la réponse. */
  le: string;
}

/**
 * Les chiffres viennent du serveur : lui seul a les saisies de tous les appareils. Ils sont relus
 * après chaque synchronisation, donc avec les ventes que cet appareil vient d'envoyer.
 */
export function useTableau(periode: Periode) {
  const { etat } = useSession();
  const [lecture, setLecture] = useState<Lecture | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (etat === "en_cours") return;
    let actif = true;
    api.GET("/api/v1/tableau/", { params: { query: { periode } } }).then(
      ({ data }) => {
        if (!actif) return;
        if (data) setLecture({ periode, tableau: data, le: new Date().toISOString() });
        setMessage(data ? "" : "Le tableau de bord n’a pas pu être chargé.");
      },
      (erreur) => {
        if (!actif) return;
        setMessage(
          erreur instanceof HorsLigne
            ? "Le tableau de bord se consulte avec une connexion internet."
            : "Le tableau de bord n’a pas pu être chargé.",
        );
      },
    );
    return () => {
      actif = false;
    };
  }, [periode, etat]);

  return { lecture, message };
}
