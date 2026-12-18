import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    // happy-dom fournit les API navigateur (IndexedDB exceptée) aux tests de lib/.
    environment: "happy-dom",
    globals: true,
    include: ["lib/**/*.test.ts"],
    // Le dépôt démarre sans code métier : le premier lot ajoute les premiers tests.
    passWithNoTests: true,
  },
});
