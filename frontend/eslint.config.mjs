import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // Même règle que côté serveur : le noyau ne connaît aucun module métier.
    files: ["noyau/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [{ group: ["@/modules/*", "@/modules", "@/app/*"], message: "Le noyau ne connaît aucun module." }] },
      ],
    },
  },
  globalIgnores([".next/**", "next-env.d.ts", "noyau/api/schema.d.ts", "test-results/**", "playwright-report/**"]),
]);
