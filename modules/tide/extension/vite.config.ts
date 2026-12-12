import tailwindcss from "@tailwindcss/vite"
import viteReact from "@vitejs/plugin-react"
import { readFileSync } from "node:fs"
import { build, defineConfig, type Plugin } from "vite"
import { manifest } from "./manifest.ts"

const { version } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string }

// Content scripts can't be modules, and a module service worker isn't portable (Orion): the hook (in X's page), the
// relay and the background are each built alone as one classic script, after the pages, into the same `dist/`. The
// manifest is written with them.
const SCRIPTS = {
  hook: "src/hook.ts",
  relay: "src/relay.ts",
  overlay: "src/overlay.ts",
  background: "src/background/main.ts"
}

const extension = (mode: string): Plugin => ({
  name: "tide-extension",
  apply: "build",
  async closeBundle() {
    for (const [name, entry] of Object.entries(SCRIPTS)) {
      await build({
        configFile: false,
        plugins: name === "overlay" ? [tailwindcss(), viteReact()] : [],
        define: { "process.env.NODE_ENV": JSON.stringify(mode) },
        mode,
        logLevel: "warn",
        resolve: { tsconfigPaths: true },
        build: {
          outDir: "dist",
          emptyOutDir: false,
          minify: mode === "production",
          lib: { entry, formats: ["iife"], name: `tide_${name}`, fileName: () => `${name}.js` }
        }
      })
    }
  },
  generateBundle() {
    this.emitFile({ type: "asset", fileName: "manifest.json", source: JSON.stringify(manifest(version), null, 2) })
  }
})

export default defineConfig(({ mode }) => ({
  resolve: { tsconfigPaths: true },
  plugins: [tailwindcss(), viteReact(), extension(mode)],
  build: {
    outDir: "dist",
    emptyOutDir: true,
    minify: mode === "production",
    rollupOptions: {
      input: { popup: "popup.html", options: "options.html" }
    }
  }
}))
