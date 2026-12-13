import tailwindcss from "@tailwindcss/vite"
import viteReact from "@vitejs/plugin-react"
import { defineConfig } from "vite"

import { identityBundle } from "../../scripts/identity/Vite.ts"

export default defineConfig(({ command }) => ({
  define: command === "build" ? { "process.env.NODE_ENV": JSON.stringify("production") } : {},
  envDir: false,
  resolve: { tsconfigPaths: true, conditions: ["workspace-source", "browser", "module", "development|production"] },
  plugins: [tailwindcss(), viteReact()],
  server: { host: "localhost", port: 4003, strictPort: true },
  build: identityBundle("share")
}))
