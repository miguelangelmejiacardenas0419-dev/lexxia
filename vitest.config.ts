import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": path.resolve("src"), "server-only": path.resolve("tests/vacio.ts") } },
  test: { environment: "node", include: ["tests/**/*.test.ts"], testTimeout: 15_000, fileParallelism: false, setupFiles: ["tests/preparar.ts"] },
});
