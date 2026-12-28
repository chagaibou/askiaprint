"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { Check } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, useState } from "react";
import { type SaisieImprimerie, useImprimerie } from "../imprimerie";
import { useSession } from "../session";
import { Bouton, Carte, Champ, Titre, Vide } from "../ui";

export function EcranImprimerie() {
  const { base, ecrire } = useSession();
  const router = useRouter();
  const aReprendre = useSearchParams().get("reprendre");
  const imprimerie = useImprimerie();
  const [enregistre, setEnregistre] = useState(false);
  // Une saisie refusée par le serveur, rouverte depuis « Envois ». `null` : rien à reprendre.
  const refusee = useLiveQuery(
    async () => (aReprendre && (await base.operations.where("id").equals(aReprendre).first())) || null,
    [base, aReprendre],
  );

  if (imprimerie === undefined || refusee === undefined) return null;
  if (!imprimerie) return <Vide>Connecte-toi à internet une première fois pour remplir ces informations.</Vide>;
  const depart = refusee ? (refusee.donnees as unknown as SaisieImprimerie) : imprimerie;
  const { version } = imprimerie;

  async function soumettre(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const champs = new FormData(event.currentTarget);
    const lire = (nom: string) => String(champs.get(nom)).trim();
    await ecrire("imprimerie.modifier", {
      nom: lire("nom"),
      adresse: lire("adresse"),
      telephone: lire("telephone"),
      version,
    });
    setEnregistre(true);
    if (refusee) {
      await base.operations.where("id").equals(refusee.id).delete();
      router.replace("/imprimerie");
    }
  }

  return (
    <>
      <Titre>Mon imprimerie</Titre>
      <div aria-live="polite">
        {enregistre && (
          <p className="mb-4 flex items-center gap-2 rounded-lg border border-succes bg-carte p-3 font-medium text-succes">
            <Check aria-hidden className="size-5 shrink-0" />
            C’est enregistré. Les reçus montrent ces informations.
          </p>
        )}
      </div>
      <Carte>
        {/* Une fiche changée ailleurs remplace ce qui est affiché. */}
        <form key={refusee?.id ?? version} onSubmit={soumettre} onChange={() => setEnregistre(false)} className="space-y-4">
          <p className="text-sm text-texte-secondaire">Ces informations s’impriment en haut de chaque reçu.</p>
          <Champ libelle="Nom" name="nom" defaultValue={depart.nom} maxLength={120} pattern=".*\S.*" required />
          <Champ
            libelle="Adresse (facultatif)"
            name="adresse"
            defaultValue={depart.adresse}
            maxLength={200}
            placeholder="Quartier, rue, ville"
          />
          <Champ
            libelle="Téléphone (facultatif)"
            name="telephone"
            type="tel"
            defaultValue={depart.telephone}
            maxLength={60}
          />
          <Bouton type="submit">Enregistrer</Bouton>
        </form>
      </Carte>
    </>
  );
}
