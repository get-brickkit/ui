import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Apart from vite.config.ts, because the site's plugins would run here too.
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "~registry": fileURLToPath(new URL("./registry", import.meta.url)),
    },
  },
  test: {
    include: ["test/**/*.test.{ts,tsx}"],
    environment: "happy-dom",
  },
});
