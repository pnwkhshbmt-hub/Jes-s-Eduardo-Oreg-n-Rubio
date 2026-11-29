import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // `server-only` lanza un error fuera del entorno react-server;
      // en pruebas unitarias se sustituye por un módulo vacío.
      "server-only": fileURLToPath(
        new URL("./tests/stubs/server-only.ts", import.meta.url),
      ),
    },
  },
  test: {
    environment: "node",
    // next-auth importa "next/server" sin extensión: Vite debe resolverlo.
    server: { deps: { inline: ["next-auth", "@auth/core"] } },
    include: ["tests/**/*.test.ts"],
  },
});
