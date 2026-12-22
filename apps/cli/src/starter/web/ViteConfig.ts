/**
 * The generated `web/vite.config.ts`. A data app adds asset delivery, file routes and the local API proxy. A system
 * app adds the kit's theme boot script, so the stored theme paints before the first frame.
 * @stability unstable
 * @since 0.0.1
 */
import { imports } from "./Imports.ts"

/**
 * The generated `web/vite.config.ts`. With `tool`, it builds one screen without the router plugin.
 * @internal
 */
export const viteConfig = (tool: boolean, system: boolean) =>
  imports([
    !tool && "import { assetDelivery } from \"@envoyos/runtime/Server\"",
    system && "import { themeBoot } from \"@envoyos/ui/theme-boot\"",
    "import tailwindcss from \"@tailwindcss/vite\"",
    !tool && "import { tanstackRouter } from \"@tanstack/router-plugin/vite\"",
    "import react from \"@vitejs/plugin-react\"",
    "import { defineConfig } from \"vite\""
  ]) +
  `
// Server modules must never reach the browser bundle.
const server = ["/@envoyos/runtime/", "/@effect/platform-node/", "/server/", "__vite-browser-external"]

export default defineConfig({
  envDir: false,
  publicDir: false,
  plugins: [${
    tool ? "" : `
    assetDelivery(),
    tanstackRouter({ target: "react", autoCodeSplitting: true, quoteStyle: "double", semicolons: false }),`
  }
    tailwindcss(),
    react(),${system ? "\n    themeBoot()," : ""}
    {
      name: "browser-boundary",
      generateBundle(_, bundle) {
        for (const chunk of Object.values(bundle)) {
          if (chunk.type !== "chunk") continue

          for (const file of Object.keys(chunk.modules)) {
            if (file.startsWith("node:") || server.some((part) => file.includes(part))) {
              this.error("Server import in browser bundle: " + file)
            }
          }
        }
      }
    }
  ],
  server: {
    host: "127.0.0.1",
    strictPort: true${
      tool ? "" : `,
    proxy: { "/api": { target: "http://127.0.0.1:" + (process.env.API_PORT ?? "4100"), changeOrigin: false } }`
    }
  },
  build: { outDir: "../dist/web", emptyOutDir: true }
})
`
