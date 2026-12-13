import tailwindcss from "@tailwindcss/vite"
import viteReact from "@vitejs/plugin-react"
import { defineConfig } from "vite"

export default defineConfig(({ mode }) => ({
  define: mode === "identity" ? { "process.env.NODE_ENV": JSON.stringify("production") } : {},
  envDir: false,
  resolve: { tsconfigPaths: true, conditions: ["workspace-source", "browser", "module", "development|production"] },
  plugins: [tailwindcss(), viteReact()],
  server: { host: "localhost", port: 4001, strictPort: true },
  build: { outDir: "dist/web", emptyOutDir: true }
}))
