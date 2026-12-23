/**
 * Inventory the public output of a single Vite build. Only emitted, versioned files qualify for reuse.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeServices } from "@effect/platform-node"
import { Effect, FileSystem, Path, Schema, type Types } from "effect"
import { createHash } from "node:crypto"
import { brotliCompressSync, constants, gzipSync } from "node:zlib"

import { recovery as recoveryProgram } from "./inline/Recovery.ts"
import { type BuildAsset, type BuildChunk, type LandingGraph, landingGraph } from "./Landing.ts"

const types: Record<string, string> = {
  html: "text/html; charset=utf-8",
  js: "text/javascript",
  css: "text/css",
  svg: "image/svg+xml",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  ico: "image/x-icon",
  woff2: "font/woff2",
  webp: "image/webp",
  avif: "image/avif",
  webmanifest: "application/manifest+json",
  json: "application/json",
  mp4: "video/mp4",
  webm: "video/webm",
  mp3: "audio/mpeg",
  wasm: "application/wasm"
}
const digest = (input: Uint8Array | string) => createHash("sha256").update(input).digest("hex")

// The program is a self-contained function, so its source text runs on its own as the page's recovery script.
const recovery = "(" + String(recoveryProgram) + ")()"

const AssetFile = Schema.Struct({
  path: Schema.String,
  type: Schema.String,
  immutable: Schema.Boolean,
  bytes: Schema.Int,
  sha256: Schema.String
})

const AssetManifest = Schema.Struct({
  release: Schema.String.check(Schema.isPattern(/^[a-f0-9]{24}$/)),
  files: Schema.Array(AssetFile)
})

/**
 * The build output is unreadable, its manifest is malformed, or the files no longer match the manifest.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class AssetError extends Schema.TaggedError<AssetError>()("AssetError", {
  reason: Schema.Literals(["Unreadable", "Malformed", "Mismatch"]),
  cause: Schema.optional(Schema.Defect())
}) {}

const fingerprinted = /^assets\/[\w.-]+-[\w-]{8,64}\.[\w]+$/

/** @internal Precompressed copies of a fingerprinted file, in order of preference, with their `Content-Encoding`. */
export const sidecars = [{ suffix: ".br", encoding: "br" }, { suffix: ".gz", encoding: "gzip" }] as const

const inventory = Effect.fnUntraced(function*(root: string, emitted: ReadonlySet<string>) {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const entries = yield* fs.readDirectory(root, { recursive: true })

  // Every app start, including a wake from sleep, verifies the build, so files are read and hashed concurrently.
  const read = yield* Effect.forEach(entries, (entry) =>
    Effect.gen(function*() {
      const relative = entry.split(path.sep).join("/")
      const sidecar = sidecars.find(({ suffix }) => relative.endsWith(suffix))
      const original = sidecar ? relative.slice(0, -sidecar.suffix.length) : relative
      const extension = original.split(".").at(-1)!
      const type = Object.hasOwn(types, extension) ? types[extension] : undefined
      if (!type || relative === "asset-manifest.json" || !/^[\w./-]+$/.test(relative)) return []

      // A sidecar takes its original's type and immutability, and exists only beside an emitted fingerprinted file.
      const immutable = emitted.has(original) && fingerprinted.test(original)
      if (sidecar && !immutable) return []

      const file = path.join(root, entry)
      if ((yield* fs.stat(file)).type !== "File") return []

      const bytes = yield* fs.readFile(file)
      return [{ path: relative, type, immutable, bytes: bytes.length, sha256: digest(bytes) }]
    }), { concurrency: 16 })
  const files: Array<typeof AssetFile.Type> = read.flat()

  return files.sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0)
})

// HTML and web manifests are rewritten when the edge renders them, so only fingerprinted text assets ship precompressed.
const precompress = Effect.fnUntraced(function*(root: string, emitted: ReadonlySet<string>) {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path

  for (const file of emitted) {
    if (!fingerprinted.test(file) || !/\.(js|css|svg|json)$/.test(file)) continue

    const bytes = yield* fs.readFile(path.join(root, file))
    if (bytes.length <= 1024) continue

    const encoded = {
      ".br": brotliCompressSync(bytes, {
        params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_SIZE_HINT]: bytes.length }
      }),
      ".gz": gzipSync(bytes, { level: 9 })
    }
    for (const { suffix } of sidecars) {
      if (encoded[suffix].length <= bytes.length * 0.9) {
        yield* fs.writeFile(path.join(root, file + suffix), encoded[suffix])
      }
    }
  }
})

const deliver = Effect.fnUntraced(function*(root: string, bundle: object) {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const guard = "assets/recover-" + digest(recovery).slice(0, 16) + ".js"

  yield* fs.makeDirectory(path.join(root, "assets"), { recursive: true })
  yield* fs.writeFileString(path.join(root, guard), recovery)

  const emitted = new Set([...Object.keys(bundle), guard])
  yield* precompress(root, emitted)

  const release = digest(JSON.stringify(yield* inventory(root, emitted))).slice(0, 24)
  const documents = new Set(["index.html", ...[...emitted].filter((file) => /^[\w-]+\.html$/.test(file))])

  for (const document of documents) {
    const html = path.join(root, document)
    const source = yield* fs.readFileString(html)
    if (!source.includes("<head>")) return yield* new AssetError({ reason: "Malformed" })

    yield* fs.writeFileString(
      html,
      source.replace(
        "<head>",
        "<head><meta name=\"asset-release\" content=\"" + release + "\"><script defer src=\"/" + guard +
          "\"></script>"
      )
    )
  }

  const files = yield* inventory(root, emitted)
  yield* fs.writeFileString(path.join(root, "asset-manifest.json"), JSON.stringify({ release, files }))
})

// Vite links the entry's static imports itself. Everything else a landing needs would start only after the entry runs.
const preloadLinks = (graph: LandingGraph) =>
  graph.preload.map((file) =>
    file.endsWith(".css")
      ? "<link rel=\"preload\" as=\"style\" crossorigin href=\"/" + file + "\">"
      : "<link rel=\"modulepreload\" crossorigin href=\"/" + file + "\">"
  ).join("")

/**
 * Include this plugin in the application's Vite configuration when serving it through web(). `landings` maps each HTML
 * document to the source modules, relative to the Vite root, that its route needs at once. The plugin links every
 * chunk of that landing outside the entry's static closure with `modulepreload`, so the route loads in one request
 * wave. A document other than `index.html` is written as a copy of `index.html` with its own links.
 * Each fingerprinted JavaScript, CSS, SVG or JSON file over 1 KiB gains `.br` (brotli quality 11) and `.gz` (gzip level 9)
 * sidecars when they save at least 10%. The asset manifest records every sidecar, so `verifiedAssets` checks them too.
 * @category building
 * @stability unstable
 * @since 0.0.1
 */
export function assetDelivery(options?: { readonly landings?: Readonly<Record<string, ReadonlyArray<string>>> }) {
  let base = ""

  return {
    name: "envoyos-assets",
    apply: "build" as const,
    configResolved(config: { readonly root: string }) {
      base = config.root
    },
    generateBundle: {
      order: "post" as const,
      handler(
        this: { emitFile(file: { type: "asset"; fileName: string; source: string }): string },
        _options: unknown,
        bundle: Record<string, BuildChunk | Types.Mutable<BuildAsset>>
      ) {
        if (!options?.landings) return

        const index = bundle["index.html"]
        if (index?.type !== "asset") throw new Error("Expected index.html in the Vite bundle.")

        const template = String(index.source)
        for (const [document, modules] of Object.entries(options.landings)) {
          const graph = landingGraph(Object.values(bundle), modules.map((module) => base + "/" + module))
          const source = template.replace("</head>", () => preloadLinks(graph) + "</head>")

          if (document === "index.html") index.source = source
          else this.emitFile({ type: "asset", fileName: document, source })
        }
      }
    },
    writeBundle(options: { readonly dir?: string | undefined }, bundle: object) {
      const root = options.dir
      if (!root) throw new Error("Expected a Vite output directory.")
      // oxlint-disable-next-line no-restricted-properties, envoyos/no-call-provide -- Vite awaits this build entry.
      return Effect.runPromise(deliver(root, bundle).pipe(Effect.provide(NodeServices.layer)))
    }
  }
}

/**
 * Verify the read-only build once before admitting requests. Fails with `AssetError` when the build cannot be read,
 * the manifest does not decode, or a file differs from the manifest.
 * @category building
 * @stability unstable
 * @since 0.0.1
 */
export const verifiedAssets = Effect.fn("Assets.verify")(function*(root: string) {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const source = yield* fs.readFileString(path.join(root, "asset-manifest.json")).pipe(
    Effect.mapError((cause) => new AssetError({ reason: "Unreadable", cause }))
  )
  const manifest = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(AssetManifest))(source).pipe(
    Effect.mapError((cause) => new AssetError({ reason: "Malformed", cause }))
  )
  const files = yield* inventory(
    root,
    new Set(manifest.files.filter((file) => file.immutable).map((file) => file.path))
  )
    .pipe(Effect.mapError((cause) => new AssetError({ reason: "Unreadable", cause })))

  if (JSON.stringify(files) !== JSON.stringify(manifest.files)) return yield* new AssetError({ reason: "Mismatch" })

  return { release: manifest.release, files: new Map(files.map((file) => ["/" + file.path, file])) }
})
