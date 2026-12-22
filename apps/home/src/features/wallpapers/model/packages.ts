/**
 * Translate between portable archives and structured-cloneable device records.
 * @stability unstable
 * @since 0.0.1
 */
import { unpackAsync } from "@envoyos/protocol/AsyncArchive"
import { entryFormats, type Manifest } from "@envoyos/protocol/Wallpaper"
import { encodePackage, maxBytes } from "@envoyos/protocol/WallpaperArchive"
import { decodeScene } from "@envoyos/protocol/WallpaperScene"
import { defaultFormatSettings, makeFormat } from "@envoyos/ui/format"
import { Effect, Result } from "effect"

import type { Artwork } from "./storage.ts"

// Byte sizes do not depend on the owner's clock, so the default settings suffice.
const format = makeFormat(defaultFormatSettings)

const types: Record<string, string> = {
  webp: "image/webp",
  avif: "image/avif",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webm: "video/webm",
  mp4: "video/mp4",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  ogg: "audio/ogg",
  m4a: "audio/mp4",
  aac: "audio/aac",
  opus: "audio/ogg",
  svg: "image/svg+xml",
  css: "text/css",
  js: "text/javascript",
  mjs: "text/javascript",
  html: "text/html",
  json: "application/json",
  woff2: "font/woff2"
}
const extension = (path: string) => path.split(".").at(-1)?.toLowerCase() ?? ""

/** @internal */
export function localAsset(path: string, content: Uint8Array) {
  return new Blob([content.slice()], { type: types[extension(path)] ?? "application/octet-stream" })
}

const read = (blob: Blob) =>
  Effect.tryPromise(() => blob.arrayBuffer()).pipe(Effect.map((buffer) => new Uint8Array(buffer)))

/** @internal */
export const restore = Effect.fnUntraced(function*(blob: Blob, name: string, id: string) {
  if (blob.size > maxBytes) return yield* Effect.fail("Choose a wallpaper under " + format.bytes(maxBytes) + ".")

  const bytes = yield* read(blob)
  const unpacked = yield* unpackAsync(bytes, name).pipe(Effect.mapError((error) => error.message.slice(0, 180)))

  const artwork = Result.gen(function*() {
    const { manifest, files: entries } = unpacked
    const files = new Map<string, Blob>()

    for (const [path, content] of Object.entries(entries)) {
      if (path === "wallpaper.json") continue
      files.set(path, localAsset(path, content))
    }

    if (manifest.type === "scene") {
      const source = new TextDecoder().decode(entries[manifest.entry])
      const scene = yield* decodeScene(source, new Set(files.keys()))

      return { id, manifest, files, scene } satisfies Artwork
    }

    return { id, manifest, files } satisfies Artwork
  })

  return yield* Effect.fromResult(artwork).pipe(Effect.mapError((error) => error.message.slice(0, 180)))
})

/** @internal */
export const archive = Effect.fnUntraced(function*(item: Artwork) {
  const entries: Record<string, Uint8Array> = Object.create(null)
  let size = 0

  for (const [path, file] of item.files) {
    size += file.size

    if (size > maxBytes) return yield* Effect.fail("Keep the package under " + format.bytes(maxBytes) + ".")
    entries[path] = yield* read(file)
  }

  const bytes = yield* Effect.fromResult(encodePackage(item.manifest, entries)).pipe(
    Effect.mapError(() => "Couldn’t pack this wallpaper. Check its size and file names.")
  )

  return new File(
    [bytes.slice()],
    item.manifest.name.replace(/[^\p{L}\p{N} _-]/gu, "_") + ".envoywall",
    { type: "application/zip" }
  )
})

function poster(source: CanvasImageSource, width: number, height: number) {
  return Effect.callback<Blob, string>((resume) => {
    if (!width || !height || width * height > 64000000) {
      return resume(Effect.fail("Choose a picture or video up to 64 megapixels."))
    }

    const canvas = document.createElement("canvas")
    const scale = Math.min(1, 1280 / Math.max(width, height))
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))
    canvas.getContext("2d")!.drawImage(source, 0, 0, canvas.width, canvas.height)
    canvas.toBlob(
      (blob) => resume(blob ? Effect.succeed(blob) : Effect.fail("Couldn’t create a preview.")),
      "image/webp",
      .87
    )
  })
}

/** @internal */
export const imagePreview = (file: Blob) =>
  Effect.acquireUseRelease(
    Effect.tryPromise(() => createImageBitmap(file)).pipe(
      Effect.mapError(() => "This browser couldn’t decode the image.")
    ),
    (image) => poster(image, image.width, image.height),
    (image) => Effect.sync(() => image.close())
  )

function videoPoster(file: Blob) {
  return Effect.acquireUseRelease(
    Effect.sync(() => {
      const video = document.createElement("video")
      video.muted = true
      video.playsInline = true
      video.preload = "auto"
      video.src = URL.createObjectURL(file)

      return video
    }),
    (video) =>
      Effect.callback<void, string>((resume) => {
        video.onloadeddata = () => resume(Effect.void)
        video.onerror = () => resume(Effect.fail("This browser couldn’t play the video."))
      }).pipe(Effect.timeout("15 seconds"), Effect.andThen(() => poster(video, video.videoWidth, video.videoHeight))),
    (video) => Effect.sync(() => {
      URL.revokeObjectURL(video.src)
      video.removeAttribute("src")
      video.load()
    })
  )
}

/** @internal */
export const install = Effect.fnUntraced(function*(file: File) {
  if (file.size > maxBytes) return yield* Effect.fail("Choose a file under " + format.bytes(maxBytes) + ".")

  const id = "wall-" + crypto.randomUUID()
  const name = file.name.replace(/\.[^.]+$/, "").trim().slice(0, 96) || "Untitled"

  if (/\.(zip|envoywall)$/i.test(file.name)) return yield* restore(file, name, id)

  const type = entryFormats.video.test(file.name) ? "video" : "image"
  if (!entryFormats[type].test(file.name)) {
    return yield* Effect.fail("Choose an image, MP4, WebM, ZIP or .envoywall file.")
  }

  const preview = yield* (type === "video" ? videoPoster(file) : imagePreview(file))
  const entry = "original." + extension(file.name)
  const posterPath = preview.type === "image/png" ? "preview.png" : "preview.webp"
  const manifest: Manifest = {
    schemaVersion: 1,
    id,
    name,
    author: "You",
    version: "1.0.0",
    entry,
    type,
    preview: posterPath,
    poster: posterPath
  }

  if (preview.size + file.size + 1024 > maxBytes) {
    return yield* Effect.fail("Choose a smaller file to leave space for a preview.")
  }

  return { id, manifest, files: new Map<string, Blob>([[entry, file], [posterPath, preview]]) } satisfies Artwork
})
