/**
 * Host-owned jobs on published versions. Store output references, never extracted text or signed URLs.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeServices } from "@effect/platform-node"
import { sha256Hex } from "@envoyos/crypto/Digest"
import { type Call, denied } from "@envoyos/identity/Contract"
import type { Job } from "@envoyos/sdk/Processing"
import { type Access, processingLimit } from "@envoyos/storage/Contract"
import { type lookup, mutate } from "@envoyos/storage/Objects"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { reserve } from "@envoyos/storage/uploads/Reservation"
import { processingJobs } from "@envoyos/storage/uploads/Schema"
import { complete } from "@envoyos/storage/uploads/Uploads"
import { and, eq } from "drizzle-orm"
import { Config, Effect } from "effect"
import sharp from "sharp"
import { preview, recognize, scan } from "./Files.ts"
import { collect, ProcessingError } from "./Transport.ts"

type Input = NonNullable<Effect.Success<ReturnType<typeof lookup>>>
type Request = typeof Job.Type

const adapter = Effect.fnUntraced(function*(kind: Request["kind"], mediaType: string) {
  switch (kind) {
    case "metadata":
      return mediaType.startsWith("image/") ? "sharp" : "local"
    case "scan":
      return yield* Config.String("SCAN_PROVIDER").pipe(Config.withDefault("clamav"))
    case "ocr":
      return yield* Config.String("OCR_PROVIDER").pipe(Config.withDefault("tesseract"))
    case "pdf":
      return yield* Config.String("PDF_PROVIDER").pipe(Config.withDefault("local"))
    case "derivative":
    case "thumbnail":
      return kind === "derivative" && mediaType === "application/pdf"
        ? yield* Config.String("PDF_PROVIDER").pipe(Config.withDefault("local"))
        : yield* Config.String("MEDIA_PROVIDER").pipe(Config.withDefault("sharp"))
  }
})

const perform = Effect.fnUntraced(
  function*(call: Call, access: Access, input: Input, kind: Request["kind"], key: string) {
    if (kind === "metadata" && !input.mediaType.startsWith("image/")) {
      return JSON.stringify({ bytes: input.bytes, mediaType: input.mediaType, sha256: input.sha256 })
    }
    if (input.bytes > processingLimit) return yield* new ProcessingError({ reason: "TooLarge" })
    const provider = yield* StorageProvider
    const bytes = yield* collect(yield* provider.read(input.location, input.key))
    if (bytes.length !== input.bytes || sha256Hex(bytes) !== input.sha256) {
      return yield* new ProcessingError({ reason: "Infected" })
    }
    if (kind === "metadata") {
      const { format, width, height, pages } = yield* Effect.tryPromise({
        try: () => sharp(bytes, { limitInputPixels: 40000000 }).metadata(),
        catch: () => new ProcessingError({ reason: "InvalidInput" })
      })
      return JSON.stringify({
        bytes: input.bytes,
        mediaType: input.mediaType,
        sha256: input.sha256,
        format,
        width,
        height,
        pages
      })
    }
    if (kind === "scan") {
      yield* scan(bytes)
      return null
    }
    const text = kind === "ocr"
    const body = text ?
      Buffer.from(
        yield* recognize(bytes, {
          actor: { owner: access.owner, apps: [access.app], fresh: false, trace: call.traceId },
          app: access.app,
          profile: yield* Config.NonEmptyString("UPLOAD_OCR_PROFILE").pipe(Config.withDefault("ocr")),
          key
        })
      ) :
      yield* preview(
        kind === "pdf" || (kind === "derivative" && input.mediaType === "application/pdf") ? "pdf" : "thumbnail",
        bytes
      )
    if (!input.collectionId) return yield* denied
    const row = yield* reserve(access, {
      name: input.name.slice(0, 235) + (text ? ".ocr.txt" : ".preview.png"),
      mediaType: text ? "text/plain" : "image/png",
      bytes: body.length,
      sha256: sha256Hex(body),
      key: "job:" + key,
      sourceId: input.id,
      variant: "job-" + kind,
      collectionId: input.collectionId
    })
    if (row.state === "pending") yield* provider.put(row.location, row.key, body)
    return (yield* complete(access, row.id)).id
  },
  Effect.provide(NodeServices.layer)
)

/** @internal */
export const runJob = Effect.fn("Processing.run")(
  function*(call: Call, access: Access, input: Input, request: Request) {
    const { kind, consent } = request
    const implementation = yield* adapter(kind, input.mediaType)
    const sendsOutput = kind !== "metadata" && kind !== "scan" &&
      (yield* Config.String("SCAN_PROVIDER").pipe(Config.withDefault(""))) === "managed"
    if (
      !consent &&
      (sendsOutput ||
        ["external", "remote", "cloudflare", "google", "intelligence", "managed"].includes(implementation))
    ) return yield* denied
    const { tx, now } = call
    const fields = {
      app: access.app,
      owner: access.owner,
      objectId: input.id,
      version: input.version,
      kind,
      implementation,
      units: input.bytes,
      consent,
      updatedAt: now
    }
    yield* tx.insert(processingJobs).values({ ...fields, state: "running" }).onConflictDoNothing()
    const [job] = yield* tx.select().from(processingJobs).where(
      and(
        eq(processingJobs.objectId, input.id),
        eq(processingJobs.kind, kind),
        eq(processingJobs.implementation, implementation)
      )
    ).for("update")
    const { id, attempts, units } = job
    if (job.state === "completed" || job.state === "rejected") {
      return { id, implementation, attempts, units, state: job.state, output: job.output }
    }
    const result = yield* perform(call, access, input, kind, id).pipe(
      Effect.map((output) => ({ state: "completed" as const, output })),
      Effect.catchTag("ProcessingError", (error) => Effect.gen(function*() {
        if (error.reason === "Infected") {
          yield* mutate(access, input.id, "delete", access)
          return { state: "rejected" as const, output: null }
        }
        return { state: error.reason === "Unavailable" ? "retry" as const : "rejected" as const, output: null }
      }))
    )
    const recorded = { ...result, attempts: job.state === "retry" ? attempts + 1 : attempts }
    yield* tx.update(processingJobs).set({ ...recorded, consent, updatedAt: now }).where(eq(processingJobs.id, id))
    return { id, implementation, units, ...recorded }
  }
)
