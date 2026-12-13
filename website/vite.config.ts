import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import { resolve } from "node:path";

export default defineConfig({
  base: "./",
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
  },
  plugins: [react(), tailwindcss()],
  build: {
    // Browsers without native modulepreload still load the imports.
    modulePreload: { polyfill: false },
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{
            // Grouped first, or the icons chunk takes React as its dependency and every icon change renames both.
            name: "react",
            test: /\/node_modules\/(react|react-dom|scheduler)\//,
            priority: 1,
          }, {
            debugName: "dependencies",
            name(id) {
              if (!id.includes("/node_modules/")) return null;
              if (id.includes("/lucide-react/")) return "icons";
              if (id.includes("/utif/")) return "tiff";
              return "vendor";
            },
          }, {
            // Startup code that lazy chunks also import stays in one chunk instead of many small ones.
            name: "app",
            test: /\/src\//,
            minShareCount: 2,
          }],
        },
      },
    },
  },
  resolve: {
    alias: {
      "@": resolve(import.meta.dirname, "./src"),
    },
  },
});
