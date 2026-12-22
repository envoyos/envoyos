import { previewBundle } from "@envoyos/preview/Vite"
import { contentSecurityPolicy } from "@envoyos/protocol/SecurityPolicy"
import { wallpaperFrame, widgetFrame } from "@envoyos/protocol/WallpaperFrame"
import { themeBoot } from "@envoyos/ui/theme-boot"
import tailwindcss from "@tailwindcss/vite"
import { tanstackRouter } from "@tanstack/router-plugin/vite"
import viteReact from "@vitejs/plugin-react"
import { resolve } from "node:path"
import { defineConfig, type Plugin } from "vite"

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

export default defineConfig({
  envDir: false,
  resolve: { tsconfigPaths: true, conditions: ["workspace-source", "browser", "module", "development|production"] },
  plugins: [
    themeBoot(),
    tailwindcss(),
    tanstackRouter({ target: "react", autoCodeSplitting: true, quoteStyle: "double", semicolons: false }),
    viteReact(),
    frameDocuments(),
    // The page's styles cover the preview and the frame documents are the page's alone, so the bundle needs only React.
    previewBundle({ entry: resolve(import.meta.dirname, "src/preview/root.tsx"), plugins: [viteReact()] })
  ],
  server: { host: "localhost", port: 4001, strictPort: true },
  worker: { format: "es" },
  build: { outDir: "dist/web", emptyOutDir: true }
})
