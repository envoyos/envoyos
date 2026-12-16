/**
 * Inventory the public output of a single Vite build. Only emitted, versioned files qualify for reuse.
 * @stability unstable
 * @since 0.0.1
 */
import { createHash } from "node:crypto"
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { join, relative } from "node:path"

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

function inventory(root: string, emitted: ReadonlySet<string>) {
  return readdirSync(root, { recursive: true, withFileTypes: true }).flatMap((entry) => {
    if (!entry.isFile()) return []
    const path = relative(root, join(entry.parentPath, entry.name))
    const extension = entry.name.split(".").at(-1)!
    const type = Object.hasOwn(types, extension) ? types[extension] : undefined
    if (!type || path === "asset-manifest.json" || !/^[\w./-]+$/.test(path)) return []

    const bytes = readFileSync(join(root, path))
    const immutable = emitted.has(path) && /^assets\/[\w.-]+-[\w-]{8,64}\.[\w]+$/.test(path)
    return [{ path, type, immutable, bytes: bytes.length, sha256: digest(bytes) }]
  }).sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0)
}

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
      const guard = "assets/recover-" + digest(recovery).slice(0, 16) + ".js"
      mkdirSync(join(root, "assets"), { recursive: true })
      writeFileSync(join(root, guard), recovery)
      const emitted = new Set([...Object.keys(bundle), guard])
      const files = inventory(root, emitted)
      const release = digest(JSON.stringify(files)).slice(0, 24)
      const html = join(root, "index.html")
      const source = readFileSync(html, "utf8")
      if (!source.includes("<head>")) throw new Error("Expected a document head in index.html.")
      writeFileSync(
        html,
        source.replace(
          "<head>",
          "<head><meta name=\"asset-release\" content=\"" + release + "\"><script defer src=\"/" + guard +
            "\"></script>"
        )
      )
      writeFileSync(join(root, "asset-manifest.json"), JSON.stringify({ release, files: inventory(root, emitted) }))
    }
  }
}

/**
 * Verify the read-only build once before admitting requests.
 * @category building
 * @stability unstable
 * @since 0.0.1
 */
export function verifiedAssets(root: string) {
  const manifest = JSON.parse(readFileSync(join(root, "asset-manifest.json"), "utf8")) as {
    release: string
    files: ReturnType<typeof inventory>
  }
  const files = inventory(root, new Set(manifest.files.filter((file) => file.immutable).map((file) => file.path)))
  if (!/^[a-f0-9]{24}$/.test(manifest.release) || JSON.stringify(files) !== JSON.stringify(manifest.files)) {
    throw new Error("Asset manifest does not match the application build.")
  }
  return { release: manifest.release, files: new Map(files.map((file) => ["/" + file.path, file])) }
}
