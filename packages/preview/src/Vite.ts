/**
 * The Vite plugin that builds an app's preview as a bundle of its own. A bundle shares each module once, so the
 * preview's in-page server would add the parts of the Effect modules it uses to the page's own chunks, even behind a
 * dynamic import. The build bundles the preview entry on its own instead, with its own copy of React and the runtime,
 * and the page imports it by URL. The dev server serves it as source. A `production` build leaves the preview out, so a
 * release ships none of it.
 * @stability unstable
 * @since 0.0.1
 */
import { build, type Plugin, type PluginOption, type Rolldown, type UserConfig } from "vite"

/**
 * What the preview bundle builds.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Options {
  /** The absolute path of the preview entry, such as `src/preview/root.tsx`. */
  readonly entry: string
  /** The nested build's plugins, such as React. The page's plugins are not inherited. */
  readonly plugins: ReadonlyArray<PluginOption>
}

// What the page imports in place of the entry when the build leaves the preview out. Importing it fails, so a gate that
// opens on such a build reports why instead of rendering nothing.
const absent = "\0envoyos-preview-absent"

/**
 * Bundle `entry` on its own in builds of any mode but `production`, such as `vite build --mode preview`. The page's
 * dynamic import of `entry` becomes an import of the bundle's entry chunk by absolute URL, and every file of the bundle
 * is emitted under `assets/preview-*`. The nested build takes the page's mode, `resolve`, `define` and worker format,
 * so the preview resolves and replaces what the page does. The entry chunk loads no CSS: the page's own styles must
 * cover the preview.
 *
 * A `production` build, the default of `vite build`, emits no preview file. The page's import of `entry` then loads a
 * module that fails with an error naming the missing mode, so the page must catch the import's failure.
 * @stability unstable
 * @category plugins
 * @since 0.0.1
 */
export const previewBundle = (options: Options): Plugin => {
  const name = options.entry.slice(options.entry.lastIndexOf("/") + 1)
  let page: UserConfig = {}
  let root = ""
  let mode = "production"
  let files: ReadonlyArray<Rolldown.OutputChunk | Rolldown.OutputAsset> = []
  let entry = ""
  let included = false

  return {
    name: "envoyos-preview-bundle",
    apply: "build",
    // Before Vite resolves the import to the source file.
    enforce: "pre",
    config(config) {
      page = config
    },
    configResolved(config) {
      root = config.root
      mode = config.mode
      included = mode !== "production"
    },
    buildStart() {
      if (!included) return

      return build({
        configFile: false,
        envDir: false,
        publicDir: false,
        logLevel: "warn",
        root,
        mode,
        ...page.resolve && { resolve: page.resolve },
        ...page.define && { define: page.define },
        ...page.worker?.format && { worker: { format: page.worker.format } },
        plugins: [...options.plugins],
        build: {
          write: false,
          modulePreload: false,
          rolldownOptions: {
            input: options.entry,
            preserveEntrySignatures: "exports-only",
            output: {
              entryFileNames: "assets/preview-[hash].js",
              chunkFileNames: "assets/preview-[name]-[hash].js",
              assetFileNames: "assets/preview-[name]-[hash][extname]"
            }
          }
        }
      }).then((result) => {
        const outputs = Array.isArray(result) ? result.flatMap((one) => one.output) : "output" in result
          ? result.output
          : []

        files = outputs
        entry = outputs.find((file) => file.type === "chunk" && file.isEntry)?.fileName ?? ""
        if (!entry) this.error("The preview bundle has no entry chunk")
      })
    },
    resolveId(source, importer, resolveOptions) {
      // Most imports cannot name the entry, so they skip the second resolution.
      if (!importer || !source.endsWith(name)) return null

      return this.resolve(source, importer, { ...resolveOptions, skipSelf: true }).then((resolved) => {
        if (resolved?.id !== options.entry) return null

        // Kept as written: the page loads the bundle from the site root.
        return included ? { id: "/" + entry, external: "absolute" as const } : absent
      })
    },
    load(id) {
      if (id !== absent) return null

      return "throw new Error(" +
        JSON.stringify("This build leaves out the preview. Build with `vite build --mode preview` to include it.") + ")"
    },
    generateBundle(_, bundle) {
      // Both builds may bundle the same worker and emit the same file.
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
