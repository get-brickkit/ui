import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  root: at("."),
  logLevel: "warn",
  plugins: [
    {
      // The screens of the guide import the items from where the CLI puts them.
      name: "installed-items",
      enforce: "pre",
      resolveId(source, importer) {
        const [, file] = /\/components\/brick\/(.+)$/.exec(source) ?? [];
        if (!file) return null;
        const framework = importer?.includes("/effect/") ? "effect" : "react";
        const folder = file.startsWith("core/") ? "" : `${framework}/`;
        return this.resolve(at(`../../registry/${folder}${file}`), importer);
      },
    },
    tailwindcss(),
    react(),
  ],
  resolve: {
    alias: { "~registry": at("../../registry"), "@": at("../../src") },
  },
  build: {
    outDir: at("../../dist/test"),
    emptyOutDir: true,
    target: "es2023",
    chunkSizeWarningLimit: 5000,
  },
});
