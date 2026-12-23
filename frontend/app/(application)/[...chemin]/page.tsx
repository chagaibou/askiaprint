import { cheminsDesModules } from "@/modules";
import { EcranDeModule } from "@/noyau/ecrans/EcranDeModule";

// Les adresses viennent des manifestes : un module ajouté apporte ses écrans.
export const dynamicParams = false;

export function generateStaticParams() {
  return cheminsDesModules().map((chemin) => ({ chemin: chemin.slice(1).split("/") }));
}

export default async function PageModule({ params }: PageProps<"/[...chemin]">) {
  const { chemin } = await params;
  return <EcranDeModule chemin={`/${chemin.join("/")}`} />;
}
