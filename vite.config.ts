import { setDefaultAutoSelectFamilyAttemptTimeout } from "node:net";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Prerendering fetches from localhost, and a busy computer needs longer to
// answer than the 250 ms Node waits.
setDefaultAutoSelectFamilyAttemptTimeout(10_000);

export default defineConfig({
  server: { port: 5290, strictPort: true },
  preview: { port: 5290, strictPort: true },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "~registry": fileURLToPath(new URL("./registry", import.meta.url)),
    },
  },
  plugins: [
    tailwindcss(),
    tanstackStart({
      prerender: {
        enabled: true,
        failOnError: true,
        crawlLinks: true,
        // `docs.html`, not `docs/index.html`, so each page has one address.
        autoSubfolderIndex: false,
        filter: ({ path }) => !/[#?]|\.\w+$/.test(path),
      },
    }),
    react(),
  ],
});
