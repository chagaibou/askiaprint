import { defineConfig, devices } from "@playwright/test";

// Le système complet doit déjà tourner (voir le README).
export default defineConfig({
  testDir: "e2e",
  workers: 1,
  reporter: "list",
  use: {
    baseURL: process.env.BASE_URL ?? "http://localhost:3000",
    locale: "fr-FR",
    trace: "retain-on-failure",
    launchOptions: { executablePath: process.env.CHROMIUM },
  },
  projects: [{ name: "telephone", use: { ...devices["Pixel 7"] } }],
});
