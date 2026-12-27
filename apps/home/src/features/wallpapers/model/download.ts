/**
 * Bound each response before opening it. A failed update never replaces installed artwork.
 * @stability unstable
 * @since 0.0.1
 */
import { WallpaperCatalog } from "@envoyos/protocol/WallpaperArchive"
import { Effect, Schema } from "effect"

import { soundtrack } from "../../home/model/soundtrack.ts"
import { illustration } from "../../home/paint/illustration.ts"
import { restore } from "./packages.ts"
import { type Installed, type Offer, releaseKey } from "./packCatalog.ts"

const envelope = Schema.fromJsonString(Schema.Struct({ payload: Schema.String, signature: Schema.String }))
const catalog = Schema.fromJsonString(WallpaperCatalog)
const invalid = "Couldn’t verify this wallpaper download. Check for updates and retry."
const idle = "30 seconds"

/**
 * Why a download failed, in words that say what to do: the server's status, or no status when no answer arrived.
 * @internal
 */
export function downloadFailure(status: number | undefined, online: boolean, subject: "wallpaper" | "catalog") {
  if (status === 404 || status === 410) {
    return subject === "catalog"
      ? "The wallpaper list isn’t available yet. Try again later."
      : "This wallpaper isn’t available yet. Try again later."
  }

  if (status !== undefined) return "The wallpaper library isn’t answering. Try again in a few minutes."

  return online
    ? "Couldn’t open the wallpaper library. An ad blocker or your network may be blocking it."
    : "You’re offline. Connect to the internet and try again."
}

function base64(value: string) {
  return Uint8Array.from(atob(value), (c) => c.charCodeAt(0))
}

/** @internal */
export const verifyCatalog = Effect.fnUntraced(function*(source: string, pem: string) {
  const { payload, signature } = yield* Schema.decodeUnknownEffect(envelope)(source)
  const key = yield* Effect.tryPromise(() =>
    crypto.subtle.importKey("spki", base64(pem.replace(/-----[^-]+-----/g, "")), "Ed25519", false, ["verify"])
  )
  const bytes = yield* Effect.try(() => base64(payload))
  const valid = yield* Effect.tryPromise(() => crypto.subtle.verify("Ed25519", key, base64(signature), bytes))

  if (!valid) return yield* Effect.fail(invalid)

  const { offers } = yield* Schema.decodeUnknownEffect(catalog)(new TextDecoder().decode(bytes))

  return offers
})

const receive = Effect.fnUntraced(function*(
  path: string,
  preview: boolean,
  limit: number,
  report?: (received: number) => void
) {
  const subject = report ? "wallpaper" : "catalog"
  const lost = () => downloadFailure(undefined, navigator.onLine, subject)
  const local = location.hostname === "localhost" || location.hostname.endsWith(".localhost")
  if (preview && !local) return yield* Effect.fail("Use the local preview to try wallpaper downloads.")

  const base = local ? "/dist/wallpapers/" : "https://raw.githubusercontent.com/envoyos/envoyos/wallpaper-assets/"
  // A stalled connection fails after 30 seconds without data. A slow one that keeps sending finishes, however long a
  // large pack takes.
  const response = yield* Effect.tryPromise({
    try: (signal) =>
      fetch(base + path, { signal, credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store" }),
    catch: lost
  }).pipe(Effect.timeout(idle))

  // A development server answers a missing file with the app's page.
  const missing = response.headers.get("content-type")?.startsWith("text/html")
  if (missing || !response.ok || !response.body) {
    return yield* Effect.fail(downloadFailure(missing ? 404 : response.status, navigator.onLine, subject))
  }

  const reader = response.body.getReader()
  const bytes = new Uint8Array(limit)
  let received = 0
  let percent = 0

  return yield* Effect.gen(function*() {
    while (true) {
      const chunk = yield* Effect.tryPromise({ try: () => reader.read(), catch: lost }).pipe(
        Effect.timeout(idle)
      )

      if (chunk.done) return bytes.subarray(0, received)
      if (received + chunk.value.length > limit) return yield* Effect.fail(invalid)

      bytes.set(chunk.value, received)
      received += chunk.value.length
      const progress = Math.floor(100 * received / limit)

      if (progress !== percent) {
        percent = progress
        report?.(received)
      }
    }
  }).pipe(Effect.ensuring(Effect.sync(() => {
    void reader.cancel()
  })))
})

/** @internal */
export const refreshCatalog = Effect.fnUntraced(function*(preview: boolean) {
  const local = location.hostname === "localhost" || location.hostname.endsWith(".localhost")
  if (!releaseKey && !local) {
    return yield* Effect.fail("This build has no release key. Use an official build to check for updates.")
  }

  const fixture = local && (preview || !releaseKey)
  const bytes = yield* receive(fixture ? "catalog.json" : "signed.json", preview, 65536)
  const source = new TextDecoder().decode(bytes)

  if (fixture) {
    const pinned = yield* Schema.decodeUnknownEffect(catalog)(source).pipe(Effect.mapError(() => invalid))

    return pinned.offers
  }

  return yield* verifyCatalog(source, releaseKey).pipe(Effect.mapError(() => invalid))
})

/** @internal */
export const installPack = Effect.fnUntraced(function*(
  offer: Offer,
  preview: boolean,
  report: (received: number) => void
) {
  const bytes = yield* receive(offer.sha256 + ".zip", preview, offer.bytes, report)

  if (bytes.length !== offer.bytes) return yield* Effect.fail(invalid)

  const digest = yield* Effect.tryPromise({
    try: () => crypto.subtle.digest("SHA-256", bytes),
    catch: () => invalid
  })
  const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("")

  if (hex !== offer.sha256) return yield* Effect.fail(invalid)

  const { files, manifest } = yield* restore(new Blob([bytes]), offer.id, offer.id).pipe(Effect.mapError(() => invalid))
  const inputs = illustration(offer.id, files)
  const names = ["preview.webp", ...inputs?.images ?? [], ...soundtrack(offer.id).map((track) => track.entry)]
  // The scene's renderer picks its Ultra HD images when the pack carries them, and names them `-hd`.
  const ultra = inputs?.images.some((name) => /-hd\.[a-z]+$/.test(name)) ?? false

  if (
    !inputs || manifest.id !== "envoyos." + offer.id || manifest.version !== offer.version ||
    files.size !== names.length || names.some((name) => !files.get(name)?.size) ||
    (offer.quality === "ultra") !== ultra
  ) return yield* Effect.fail(invalid)

  return { ...offer, files } satisfies Installed
})
