"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { UserPlus } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, useState } from "react";
import { useSession } from "@/noyau/session";
import { Bouton, Carte, Champ, Statut, Titre, Vide } from "@/noyau/ui";
import { chercher, type ClientAffiche, type SaisieClient } from "./donnees";
import { useClients } from "./useClients";

const NOUVEAU: SaisieClient = { nom: "", telephone: "", note: "" };

export function EcranClients() {
  const { base, peut, ecrire } = useSession();
  const router = useRouter();
  const aReprendre = useSearchParams().get("reprendre");
  const clients = useClients();
  const [recherche, setRecherche] = useState("");
  const [edition, setEdition] = useState<ClientAffiche | "nouveau" | null>(null);

  // Une saisie refusée par le serveur, rouverte depuis « Envois ».
  const refusee = useLiveQuery(
    async () => (aReprendre ? await base.operations.where("id").equals(aReprendre).first() : undefined),
    [base, aReprendre],
  );

  if (!clients) return null;
  const peutGerer = peut("clients.gerer");

  async function enregistrer(client: ClientAffiche | null, saisie: SaisieClient) {
    if (client) await ecrire("client.modifier", { id: client.id, version: client.version, ...saisie });
    else await ecrire("client.creer", { id: crypto.randomUUID(), ...saisie });
  }

  if (peutGerer && refusee) {
    // Une modification repart de la fiche actuelle ; une création refusée recommence à neuf.
    const actuel =
      refusee.type === "client.modifier" ? clients.find((c) => c.id === refusee.donnees.id) : undefined;
    return (
      <FormulaireClient
        titre="Corriger la saisie"
        depart={refusee.donnees as unknown as SaisieClient}
        onFermer={() => router.replace("/envois")}
        onEnregistrer={async (saisie) => {
          await enregistrer(actuel ?? null, saisie);
          await base.operations.where("id").equals(refusee.id).delete();
          router.replace("/clients");
        }}
      />
    );
  }

  if (peutGerer && edition) {
    const client = edition === "nouveau" ? null : edition;
    return (
      <FormulaireClient
        titre={client ? "Modifier le client" : "Nouveau client"}
        depart={client ?? NOUVEAU}
        onFermer={() => setEdition(null)}
        onEnregistrer={async (saisie) => {
          await enregistrer(client, saisie);
          setEdition(null);
        }}
      />
    );
  }

  const trouves = chercher(clients, recherche);
  return (
    <>
      <Titre
        action={
          peutGerer && (
            <Bouton onClick={() => setEdition("nouveau")}>
              <UserPlus aria-hidden className="size-5" />
              Ajouter
            </Bouton>
          )
        }
      >
        Clients
      </Titre>
      <Champ
        libelle="Chercher par nom ou téléphone"
        type="search"
        value={recherche}
        onChange={(event) => setRecherche(event.target.value)}
      />
      <div className="mt-4">
        {trouves.length === 0 ? (
          <Vide>{recherche ? "Aucun client ne correspond." : "Aucun client pour le moment."}</Vide>
        ) : (
          <Carte bordABord>
            <ul className="divide-y divide-trait">
              {trouves.map((client) => (
                <li key={client.id}>
                  <button
                    type="button"
                    disabled={!peutGerer}
                    onClick={() => setEdition(client)}
                    className="flex min-h-14 w-full items-center justify-between gap-3 px-4 py-2 text-left enabled:cursor-pointer enabled:hover:bg-fond"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{client.nom}</span>
                      <span className="block truncate text-sm text-texte-secondaire">
                        {[client.telephone, client.note].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    {client.enAttente && <Statut ton="attente">En attente</Statut>}
                  </button>
                </li>
              ))}
            </ul>
          </Carte>
        )}
      </div>
    </>
  );
}

function FormulaireClient({
  titre,
  depart,
  onEnregistrer,
  onFermer,
}: {
  titre: string;
  depart: SaisieClient;
  onEnregistrer: (saisie: SaisieClient) => Promise<void>;
  onFermer: () => void;
}) {
  const [enCours, setEnCours] = useState(false);

  async function soumettre(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const champs = new FormData(event.currentTarget);
    const lire = (nom: string) => String(champs.get(nom) ?? "").trim();
    setEnCours(true);
    try {
      await onEnregistrer({ nom: lire("nom"), telephone: lire("telephone"), note: lire("note") });
    } finally {
      setEnCours(false);
    }
  }

  return (
    <>
      <Titre>{titre}</Titre>
      <Carte>
        <form onSubmit={soumettre} className="space-y-4">
          <Champ libelle="Nom" name="nom" defaultValue={depart.nom} maxLength={120} pattern=".*\S.*" required autoFocus />
          <Champ libelle="Téléphone" name="telephone" type="tel" defaultValue={depart.telephone} maxLength={30} />
          <Champ libelle="Note" name="note" defaultValue={depart.note} maxLength={500} />
          <div className="flex gap-2">
            <Bouton type="submit" disabled={enCours}>
              Enregistrer
            </Bouton>
            <Bouton variante="secondaire" onClick={onFermer}>
              Annuler
            </Bouton>
          </div>
        </form>
      </Carte>
    </>
  );
}
