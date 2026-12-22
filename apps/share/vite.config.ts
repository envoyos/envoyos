import tailwindcss from "@tailwindcss/vite"
import viteReact from "@vitejs/plugin-react"
import { resolve } from "node:path"
import { build, defineConfig, type Plugin, type Rolldown } from "vite"

const resolveOptions = {
  tsconfigPaths: true,
  conditions: ["workspace-source", "browser", "module", "development|production"]
}

const previewEntry = resolve(import.meta.dirname, "src/preview/root.tsx")

// A bundle shares each module once, so the preview's in-page server would add the parts of the Effect modules it
// uses to the page's own chunk, even behind a dynamic import. The build bundles the preview on its own instead, with
// its own copy of what it needs, and the page imports it by URL. The dev server serves it as source.
function previewBundle(): Plugin {
  let files: ReadonlyArray<Rolldown.OutputChunk | Rolldown.OutputAsset> = []
  let entry = ""

  return {
    name: "share-preview-bundle",
    apply: "build",
    // Before Vite resolves the import to the source file.
    enforce: "pre",
    async buildStart() {
      const result = await build({
        configFile: false,
        envDir: false,
        logLevel: "warn",
        root: import.meta.dirname,
        resolve: resolveOptions,
        plugins: [viteReact()],
        build: {
          write: false,
          modulePreload: false,
          rolldownOptions: {
            input: previewEntry,
            preserveEntrySignatures: "exports-only",
            output: {
              entryFileNames: "assets/preview-[hash].js",
              chunkFileNames: "assets/preview-[name]-[hash].js",
              assetFileNames: "assets/preview-[name]-[hash][extname]"
            }
          }
        }
      })
      const outputs = Array.isArray(result) ? result.flatMap((one) => one.output) : "output" in result
        ? result.output
        : []

      files = outputs
      entry = outputs.find((file) => file.type === "chunk" && file.isEntry)?.fileName ?? ""
      if (!entry) this.error("The preview bundle has no entry chunk")
    },
    resolveId(source, importer) {
      if (!importer || resolve(importer, "..", source) !== previewEntry) return null

      // Kept as written: the page loads the bundle from the site root.
      return { id: "/" + entry, external: "absolute" }
    },
    generateBundle(_, bundle) {
      // The page bundles the upload digest worker too; the two builds emit the same file.
      for (const file of files) {
        if (bundle[file.fileName]) continue
        this.emitFile({
          type: "asset",
          fileName: file.fileName,
          source: file.type === "chunk" ? file.code : file.source
        })
      }
    }
  }
}

export default defineConfig({
  envDir: false,
  resolve: resolveOptions,
  plugins: [tailwindcss(), viteReact(), previewBundle()],
  server: { host: "localhost", port: 4003, strictPort: true },
  build: { outDir: "dist/web", emptyOutDir: true }
})
