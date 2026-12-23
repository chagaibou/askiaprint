import { cheminsDesModules } from "@/modules";

// Généré une fois par build : la liste des écrans vient des manifestes, donc un nouveau
// module est disponible hors ligne sans toucher à ce fichier.
export const dynamic = "force-static";

const VERSION = Date.now().toString(36);

export function GET() {
  const pages = ["/", "/connexion", ...cheminsDesModules()];
  const code = `
const CACHE = "askiaprint-${VERSION}";
const PAGES = ${JSON.stringify(pages)};
const DELAI_RESEAU = 4000;

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const fichiers = new Set(["/icone.svg", "/manifest.webmanifest"]);
    for (const page of PAGES) {
      const reponse = await fetch(page, { cache: "reload" });
      if (!reponse.ok) throw new Error("Page indisponible : " + page);
      const html = await reponse.clone().text();
      for (const [url] of html.matchAll(/\\/_next\\/static\\/[^"'\\\\\\s)]+/g)) fichiers.add(url);
      await cache.put(page, reponse);
    }
    await cache.addAll([...fichiers]);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const nom of await caches.keys()) if (nom !== CACHE) await caches.delete(nom);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.startsWith("/api/")) return;
  if (event.request.mode === "navigate") event.respondWith(ouvrirPage(event.request, url));
  else if (url.pathname.startsWith("/_next/static/")) event.respondWith(lireFichier(event.request));
});

async function ouvrirPage(requete, url) {
  const cache = await caches.open(CACHE);
  const enregistree = (await cache.match(url.pathname)) ?? (await cache.match("/"));
  try {
    return await fetch(requete, enregistree && { signal: AbortSignal.timeout(DELAI_RESEAU) });
  } catch (erreur) {
    if (enregistree) return enregistree;
    throw erreur;
  }
}

async function lireFichier(requete) {
  const cache = await caches.open(CACHE);
  const enregistre = await cache.match(requete);
  if (enregistre) return enregistre;
  const reponse = await fetch(requete);
  if (reponse.ok) await cache.put(requete, reponse.clone());
  return reponse;
}
`;
  return new Response(code, {
    headers: { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-cache" },
  });
}
