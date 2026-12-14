import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Publish imported assets only, so every URL under /assets/ is content-hashed.
  publicDir: false,
  build: {
    assetsInlineLimit: 0,
    rolldownOptions: {
      output: {
        assetFileNames: asset => asset.names[0]?.endsWith(".woff2")
          ? "assets/font-[hash][extname]"
          : "assets/[name]-[hash][extname]",
      },
    },
  },
  server: {
    port: 3000,
  },
});
