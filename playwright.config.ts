import { defineConfig } from "@playwright/test";
import "./scripts/entorno";

/** Usa Edge o Chrome ya instalado (LEXIA_NAVEGADOR=chrome). Requiere `npm run db` en marcha. */
export default defineConfig({
  testDir: "e2e",
  timeout: 120_000,
  expect: { timeout: 20_000 },
  workers: 2,
  fullyParallel: true,
  globalSetup: "./e2e/limpiar.ts",
  globalTeardown: "./e2e/limpiar.ts",
  reporter: "list",
  use: { baseURL: "http://localhost:3000", channel: process.env.LEXIA_NAVEGADOR ?? "msedge", locale: "es-CO", actionTimeout: 10_000, navigationTimeout: 20_000, viewport: { width: 1360, height: 900 }, trace: "retain-on-failure" },
  webServer: { command: "npm run dev:simulado", url: "http://localhost:3000/ingresar", reuseExistingServer: true, timeout: 60_000 },
});
