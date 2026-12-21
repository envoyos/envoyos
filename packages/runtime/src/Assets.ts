/**
 * Inventory the public output of a single Vite build. Only emitted, versioned files qualify for reuse.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeServices } from "@effect/platform-node"
import { Effect, FileSystem, Path, Schema } from "effect"
import { createHash } from "node:crypto"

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

// Never move drafts to storage. Only a confirmed release change can trigger an unattended reload.
const recovery = `(() => {
  const release = document.querySelector('meta[name="asset-release"]').content
  const logo = document.querySelector("[data-launch] img")
  if (logo) {
    const reveal = () => { if (logo.naturalWidth) logo.dataset.ready = "" }
    logo.addEventListener("load", reveal, {once:true})
    reveal()
  }
  let edited = false
  let pending = false
  const mark = () => { edited = true }
  addEventListener("input", mark, true)
  addEventListener("change", mark, true)
  addEventListener("vite:preloadError", async event => {
    event.preventDefault()
    if (pending) return
    pending = true
    try {
      const response = await fetch("/", {method:"HEAD", cache:"no-store", redirect:"error", signal:AbortSignal.timeout(5000)})
      const next = response.headers.get("X-Asset-Release")
      if (response.ok && next && next !== release && !edited && Date.now() - Number(sessionStorage.getItem("asset-reload")) > 60000) {
        sessionStorage.setItem("asset-reload", String(Date.now()))
        location.reload()
        return
      }
    } catch {
      // Offline or storage unavailable. Leave the current document in place.
    }
    const notice = document.createElement("aside")
    notice.role = "alert"
    notice.style.cssText = "position:fixed;bottom:12px;left:12px;right:12px;z-index:2147483647;background:#19191c;color:white;padding:16px;border-radius:12px;font:14px system-ui"
    notice.textContent = "This view could not load. Check your connection and save any edits before refreshing. "
    const retry = document.createElement("button")
    retry.textContent = "Refresh"
    retry.onclick = async () => {
      retry.disabled = true
      try {
        const response = await fetch("/", {method:"HEAD", cache:"no-store", redirect:"error", signal:AbortSignal.timeout(5000)})
        if (!response.ok) throw new Error()
        if (!edited || confirm("Refresh and discard unsaved edits?")) location.reload()
      } catch {
        retry.textContent = "Offline. Try again"
      } finally {
        retry.disabled = false
      }
    }
    notice.append(retry)
    document.body.append(notice)
  })
})()`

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

const inventory = Effect.fnUntraced(function*(root: string, emitted: ReadonlySet<string>) {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const entries = yield* fs.readDirectory(root, { recursive: true })
  const files: Array<typeof AssetFile.Type> = []

  for (const entry of entries) {
    const relative = entry.split(path.sep).join("/")
    const extension = relative.split(".").at(-1)!
    const type = Object.hasOwn(types, extension) ? types[extension] : undefined
    if (!type || relative === "asset-manifest.json" || !/^[\w./-]+$/.test(relative)) continue

    const file = path.join(root, entry)
    if ((yield* fs.stat(file)).type !== "File") continue

    const bytes = yield* fs.readFile(file)
    const immutable = emitted.has(relative) && /^assets\/[\w.-]+-[\w-]{8,64}\.[\w]+$/.test(relative)
    files.push({ path: relative, type, immutable, bytes: bytes.length, sha256: digest(bytes) })
  }

  return files.sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0)
})

const deliver = Effect.fnUntraced(function*(root: string, bundle: object) {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const guard = "assets/recover-" + digest(recovery).slice(0, 16) + ".js"

  yield* fs.makeDirectory(path.join(root, "assets"), { recursive: true })
  yield* fs.writeFileString(path.join(root, guard), recovery)

  const emitted = new Set([...Object.keys(bundle), guard])
  const release = digest(JSON.stringify(yield* inventory(root, emitted))).slice(0, 24)
  const html = path.join(root, "index.html")
  const source = yield* fs.readFileString(html)
  if (!source.includes("<head>")) return yield* Effect.die(new Error("Expected a document head in index.html."))

  yield* fs.writeFileString(
    html,
    source.replace(
      "<head>",
      "<head><meta name=\"asset-release\" content=\"" + release + "\"><script defer src=\"/" + guard +
        "\"></script>"
    )
  )

  const files = yield* inventory(root, emitted)
  yield* fs.writeFileString(path.join(root, "asset-manifest.json"), JSON.stringify({ release, files }))
})

/**
 * Include this plugin in the application's Vite configuration when serving it through web().
 * @category building
 * @stability unstable
 * @since 0.0.1
 */
export function assetDelivery() {
  return {
    name: "envoyos-assets",
    apply: "build" as const,
    writeBundle(options: { readonly dir?: string | undefined }, bundle: object) {
      const root = options.dir
      if (!root) throw new Error("Expected a Vite output directory.")
      // oxlint-disable-next-line no-restricted-properties -- Vite awaits this hook, so it is the build's entry point.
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
