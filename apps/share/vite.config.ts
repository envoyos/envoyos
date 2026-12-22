import { previewBundle } from "@envoyos/preview/Vite"
import { themeBoot } from "@envoyos/ui/theme-boot"
import tailwindcss from "@tailwindcss/vite"
import viteReact from "@vitejs/plugin-react"
import { resolve } from "node:path"
import { defineConfig } from "vite"

export default defineConfig({
  envDir: false,
  resolve: { tsconfigPaths: true, conditions: ["workspace-source", "browser", "module", "development|production"] },
  plugins: [
    themeBoot(),
    tailwindcss(),
    viteReact(),
    previewBundle({ entry: resolve(import.meta.dirname, "src/preview/root.tsx"), plugins: [viteReact()] })
  ],
  server: { host: "localhost", port: 4003, strictPort: true },
  build: { outDir: "dist/web", emptyOutDir: true }
})
