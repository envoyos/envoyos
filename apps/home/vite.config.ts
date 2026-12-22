import { previewBundle } from "@envoyos/preview/Vite"
import { contentSecurityPolicy } from "@envoyos/protocol/SecurityPolicy"
import { wallpaperFrame, widgetFrame } from "@envoyos/protocol/WallpaperFrame"
import { themeBoot } from "@envoyos/ui/theme-boot"
import tailwindcss from "@tailwindcss/vite"
import { tanstackRouter } from "@tanstack/router-plugin/vite"
import viteReact from "@vitejs/plugin-react"
import { resolve } from "node:path"
import { build, defineConfig, type Plugin, type UserConfig } from "vite"

// Packages run in frame documents loaded by URL, so they take the frame policy instead of inheriting Home's.
const frames: Record<string, string> = {
  "frames/wallpaper.html": wallpaperFrame,
  "frames/widget.html": widgetFrame
}

const frameDocuments = (): Plugin => ({
  name: "envoyos-frames",
  generateBundle() {
    for (const [fileName, source] of Object.entries(frames)) this.emitFile({ type: "asset", fileName, source })
  },
  configureServer(server) {
    server.middlewares.use((request, response, next) => {
      const source = frames[(request.url ?? "").split("?")[0]!.slice(1)]
      if (source === undefined) return next()

      const scheme = request.headers["x-forwarded-proto"] === "https" ? "https" : "http"
      const home = scheme + "://" + request.headers.host

      response.setHeader("content-type", "text/html; charset=utf-8")
      response.setHeader("cache-control", "no-cache")
      response.setHeader("content-security-policy", contentSecurityPolicy("frame", { api: "", home, scripts: [] }))
      response.end(source)
    })
  }
})

// The service worker must sit at the site root to cover every Home page, and the browser fetches it by a fixed URL, so it
// is one classic script with no imports. It bundles on its own, so the page's chunks never share its modules.
const serviceWorker = (): Plugin => {
  let page: UserConfig = {}
  let root = ""

  const bundle = (mode: string) =>
    build({
      configFile: false,
      envDir: false,
      publicDir: false,
      logLevel: "warn",
      root,
      mode,
      ...page.resolve && { resolve: page.resolve },
      build: {
        write: false,
        minify: mode === "production",
        rolldownOptions: { input: resolve(root, "src/sw.ts"), output: { format: "iife", entryFileNames: "sw.js" } }
      }
    }).then((result) => {
      const chunk =
        (Array.isArray(result) ? result.flatMap((one) => one.output) : "output" in result ? result.output : [])
          .find((file) => file.type === "chunk" && file.isEntry)
      if (chunk?.type !== "chunk") throw new Error("The service worker bundle has no entry chunk")

      return chunk.code
    })

  return {
    name: "envoyos-service-worker",
    config(config) {
      page = config
    },
    configResolved(config) {
      root = config.root
    },
    async generateBundle() {
      this.emitFile({ type: "asset", fileName: "sw.js", source: await bundle("production") })
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if ((request.url ?? "").split("?")[0] !== "/sw.js") return next()

        bundle("development").then((source) => {
          response.setHeader("content-type", "text/javascript; charset=utf-8")
          response.setHeader("cache-control", "no-cache")
          response.end(source)
        }, next)
      })
    }
  }
}

export default defineConfig({
  envDir: false,
  resolve: { tsconfigPaths: true, conditions: ["workspace-source", "browser", "module", "development|production"] },
  plugins: [
    themeBoot(),
    tailwindcss(),
    tanstackRouter({ target: "react", autoCodeSplitting: true, quoteStyle: "double", semicolons: false }),
    viteReact(),
    frameDocuments(),
    serviceWorker(),
    // The page's styles cover the preview and the frame documents are the page's alone. Tailwind builds only the
    // stylesheets of the screens that load on demand, such as the palette's.
    previewBundle({
      entry: resolve(import.meta.dirname, "src/preview/root.tsx"),
      plugins: [tailwindcss(), viteReact()]
    })
  ],
  // The default scan reads every HTML file, and the widget example's import of `@envoyos/widget` fails it. Vite then
  // finds dependencies as pages load and reloads Home after each one, mid-journey.
  optimizeDeps: { entries: ["index.html"] },
  server: { host: "localhost", port: 4001, strictPort: true },
  worker: { format: "es" },
  build: { outDir: "dist/web", emptyOutDir: true }
})
