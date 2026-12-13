/**
 * Processing policy for verified, immutable transfer candidates.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { NodeServices } from "@effect/platform-node"
import { processingLimit } from "@envoyos/storage/Contract"
import { UploadScanner } from "@envoyos/storage/provider/ProductObjects"
import { ProviderError, StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import type { Derivative } from "@envoyos/storage/uploads/Publication"
import type { Upload } from "@envoyos/storage/uploads/Schema"
import { Config, Effect, Layer } from "effect"
import { createHash } from "node:crypto"

import { preview, recognize, scan } from "./Files.ts"
import { collect, ProcessingError } from "./Transport.ts"

const previews = Config.Boolean("ENVOYOS_UPLOAD_PREVIEWS").pipe(Config.withDefault(false))
const ocr = Config.Boolean("ENVOYOS_UPLOAD_OCR").pipe(Config.withDefault(false))
const profile = Config.NonEmptyString("ENVOYOS_UPLOAD_OCR_PROFILE").pipe(Config.withDefault("ocr"))

/**
 * Convert cleared owner files only. A processor outage leaves the candidate
 * private and retryable.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const prepareUpload = Effect.fn("Processing.upload")(
  function*(row: Upload, key: string, scanned?: Uint8Array) {
    const ownerFile = !row.sourceId && !row.dropId && row.principal === row.owner
    const image = /^image\/(png|jpeg|gif|webp|avif|tiff)$/i.test(row.mediaType)
    const pdf = row.mediaType.toLowerCase() === "application/pdf"
    const video = /^video\/(mp4|webm|ogg|quicktime)$/i.test(row.mediaType) &&
      (yield* Config.String("ENVOYOS_MEDIA_PROVIDER").pipe(Config.withDefault("sharp"))) === "ffmpeg"
    const render = ownerFile && (image || pdf || video) && (yield* previews)
    const read = ownerFile && (image || pdf) && (yield* ocr)
    const outputs: Array<Derivative> = []

    if ((!render && !read) || !row.bytes || row.bytes > processingLimit) return outputs

    const provider = yield* StorageProvider
    const bytes = scanned ?? (yield* collect(yield* provider.read(row.location, key)))
    if (bytes.length !== row.bytes || createHash("sha256").update(bytes).digest("hex") !== row.sha256) {
      return yield* new ProcessingError({ reason: "Unavailable" })
    }

    const page = pdf ? yield* preview("pdf", bytes) : undefined
    if (render) {
      outputs.push({ variant: "auto-preview", body: page ?? (yield* preview("thumbnail", bytes)) })
    }
    if (read) {
      const text = yield* recognize(page ?? bytes, {
        actor: { owner: row.owner, apps: [row.app], fresh: false, trace: (yield* Effect.currentSpan).traceId },
        app: row.app,
        profile: yield* profile,
        key: row.id
      })

      if (text) outputs.push({ variant: "auto-ocr", body: Buffer.from(text) })
    }

    return outputs
  }
)

/**
 * All server roles use this layer, including product background writers.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const applicationStorage = StorageProvider.layer.pipe(
  Layer.provide(Layer.succeed(UploadScanner, (bytes) =>
    scan(bytes).pipe(
      Effect.provide(NodeServices.layer),
      Effect.mapError((error) =>
        new ProviderError({ reason: error.reason === "Unavailable" ? "Unavailable" : "Denied" })
      )
    )))
)
