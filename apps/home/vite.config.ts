import tailwindcss from "@tailwindcss/vite"
import { tanstackRouter } from "@tanstack/router-plugin/vite"
import viteReact from "@vitejs/plugin-react"
import { defineConfig } from "vite"

export default defineConfig({
  envDir: false,
  resolve: { tsconfigPaths: true, conditions: ["workspace-source", "browser", "module", "development|production"] },
  plugins: [
    tailwindcss(),
    tanstackRouter({ target: "react", autoCodeSplitting: true, quoteStyle: "double", semicolons: false }),
    viteReact()
  ],
  server: { host: "localhost", port: 4001, strictPort: true },
  worker: { format: "es" },
  build: { outDir: "dist/web", emptyOutDir: true }
})
