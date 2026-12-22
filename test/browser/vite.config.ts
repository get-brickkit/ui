import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  root: at("."),
  logLevel: "warn",
  plugins: [tailwindcss(), react()],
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
