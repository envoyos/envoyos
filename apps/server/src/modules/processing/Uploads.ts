/**
 * Processing policy for verified, immutable transfer candidates.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Hex } from "@envoyos/crypto/Digest"
import type { OwnerId } from "@envoyos/sdk/Identifiers"
import { processingLimit } from "@envoyos/storage/Contract"
import { UploadScanner } from "@envoyos/storage/provider/ProductObjects"
import { ProviderError, StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import type { Derivative } from "@envoyos/storage/uploads/Publication"
import type { Upload } from "@envoyos/storage/uploads/Schema"
import { Config, Effect, Layer } from "effect"

import { preview, recognize, scan } from "./Files.ts"
import { collect, ProcessingError } from "./Transport.ts"

const previews = Config.Boolean("UPLOAD_PREVIEWS").pipe(Config.withDefault(false))
const ocr = Config.Boolean("UPLOAD_OCR").pipe(Config.withDefault(false))
const profile = Config.NonEmptyString("UPLOAD_OCR_PROFILE").pipe(Config.withDefault("ocr"))

// Publish without an output this deployment cannot produce for the file. Only an outage keeps the upload pending.
const optional = <A, R>(effect: Effect.Effect<A, ProcessingError, R>) =>
  effect.pipe(Effect.catchIf((error) => error.reason !== "Unavailable", () => Effect.succeed(undefined)))

/**
 * Convert cleared owner files only. A processor outage leaves the candidate
 * private and retryable. Unsupported input or a disabled processor skips that output.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const prepareUpload = Effect.fn("Processing.upload")(
  function*(row: Upload & { readonly owner: OwnerId }, key: string, scanned?: Uint8Array) {
    const ownerFile = !row.sourceId && !row.dropId && row.principal === row.owner
    const image = /^image\/(png|jpeg|gif|webp|avif|tiff)$/i.test(row.mediaType)
    const pdf = row.mediaType.toLowerCase() === "application/pdf"
    const video = /^video\/(mp4|webm|ogg|quicktime)$/i.test(row.mediaType) &&
      (yield* Config.String("MEDIA_PROVIDER").pipe(Config.withDefault("sharp"))) === "ffmpeg"
    const render = ownerFile && (image || pdf || video) && (yield* previews)
    const read = ownerFile && (image || pdf) && (yield* ocr)
    const outputs: Array<Derivative> = []

    if ((!render && !read) || !row.bytes || row.bytes > processingLimit) return outputs

    const provider = yield* StorageProvider
    const bytes = scanned ?? (yield* collect(yield* provider.read(row.location, key)))
    if (bytes.length !== row.bytes || sha256Hex(bytes) !== row.sha256) {
      return yield* new ProcessingError({ reason: "Unavailable" })
    }

    // OCR providers read images only, so a PDF contributes its rendered first page.
    const page = pdf ? yield* optional(preview("pdf", bytes)) : bytes
    if (render) {
      const body = pdf ? page : yield* optional(preview("thumbnail", bytes))

      if (body) outputs.push({ variant: "auto-preview", body })
    }
    if (read && page) {
      const text = yield* optional(recognize(page, {
        actor: { owner: row.owner, apps: [row.app], fresh: false, trace: (yield* Effect.currentSpan).traceId },
        app: row.app,
        profile: yield* profile,
        key: row.id
      }))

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
  Layer.provide(Layer.effect(
    UploadScanner,
    Effect.gen(function*() {
      // The scanner runs inside storage calls, so it keeps the runtime's process and HTTP services.
      const services = yield* Effect.context<Effect.Services<ReturnType<typeof scan>>>()

      return (bytes) =>
        scan(bytes).pipe(
          Effect.provide(services),
          Effect.mapError((error) =>
            // A missing or disabled scanner never rejects a file as unsafe. It keeps the transfer pending.
            new ProviderError({
              reason: error.reason === "Unavailable" || error.reason === "Unconfigured" ? "Unavailable" : "Denied"
            })
          )
        )
    })
  ))
)
