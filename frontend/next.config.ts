import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Le code est public. Sans ces fichiers, une erreur signalée ne dit pas de quelle ligne elle vient.
  productionBrowserSourceMaps: true,
  // L'API garde ses adresses telles quelles, barre finale comprise.
  skipTrailingSlashRedirect: true,
  // En production, Caddy envoie /api directement au backend.
  async rewrites() {
    const backend = process.env.BACKEND_URL ?? "http://localhost:8000";
    return [
      // Sans cette ligne, la barre finale est perdue et Django redirige sans fin.
      { source: "/api/:chemin*/", destination: `${backend}/api/:chemin*/` },
      { source: "/api/:chemin*", destination: `${backend}/api/:chemin*` },
    ];
  },
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
};

export default nextConfig;
