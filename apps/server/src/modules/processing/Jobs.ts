/**
 * Host-owned jobs on published versions. Store output references, never extracted text or signed URLs.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeServices } from "@effect/platform-node"
import { sha256Hex } from "@envoyos/crypto/Digest"
import { Database, type Transaction } from "@envoyos/database/Database"
import type { Call } from "@envoyos/identity/Contract"
import { capacity } from "@envoyos/limits/Policy"
import { Conflict, Forbidden, Invalid, Missing } from "@envoyos/sdk/Errors"
import type { Job } from "@envoyos/sdk/Processing"
import { type Access, processingLimit } from "@envoyos/storage/Contract"
import { lookup, mutate } from "@envoyos/storage/Objects"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { reserve } from "@envoyos/storage/uploads/Reservation"
import { processingJobs } from "@envoyos/storage/uploads/Schema"
import { complete } from "@envoyos/storage/uploads/Uploads"
import { and, eq, sql } from "drizzle-orm"
import { Clock, Config, Effect, Option, Semaphore } from "effect"

import { preview, recognize, scan, scanProvider } from "./Files.ts"
import * as Images from "./Images.ts"
import { collect, ProcessingError } from "./Transport.ts"

type Input = NonNullable<Effect.Success<ReturnType<typeof lookup>>>
type Request = typeof Job.Type

const pdfProvider = Config.String("PDF_PROVIDER").pipe(Config.withDefault("local"))

const external = ["external", "remote", "cloudflare", "google", "intelligence", "managed"]

// Failed and interrupted attempts end in rejection. A busy process does not use one.
const maxAttempts = 5

const adapter = Effect.fnUntraced(function*(kind: Request["kind"], mediaType: string) {
  switch (kind) {
    case "metadata":
      return mediaType.startsWith("image/") ? "sharp" : "local"
    case "scan":
      return (yield* scanProvider) || "off"
    case "ocr":
      return yield* Config.String("OCR_PROVIDER").pipe(Config.withDefault("tesseract"))
    case "pdf":
      return yield* Config.String("PDF_PROVIDER").pipe(Config.withDefault("local"))
    case "derivative":
    case "thumbnail":
      return kind === "derivative" && mediaType === "application/pdf"
        ? yield* pdfProvider
        : yield* Config.String("MEDIA_PROVIDER").pipe(Config.withDefault("sharp"))
  }
})

// Return backpressure to the caller instead of queueing unbounded file buffers.
const slots = Semaphore.makeUnsafe(4)

const perform = Effect.fnUntraced(
  function*(trace: string, access: Access, input: Input, kind: Request["kind"], key: string) {
    if (kind === "metadata" && !input.mediaType.startsWith("image/")) {
      return JSON.stringify({ bytes: input.bytes, mediaType: input.mediaType, sha256: input.sha256 })
    }
    if (capacity({ scope: access.app, unit: "bytes", limit: processingLimit }, input.bytes).blocked) {
      return yield* new ProcessingError({ reason: "TooLarge" })
    }
    const provider = yield* StorageProvider
    const bytes = yield* collect(yield* provider.read(input.location, input.key))
    // Corrupt or truncated reads say nothing about content safety, so never delete the object here.
    if (bytes.length !== input.bytes || sha256Hex(bytes) !== input.sha256) {
      return yield* new ProcessingError({ reason: "Unavailable" })
    }
    if (kind === "metadata") {
      const sharp = yield* Images.sharp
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
    const pdf = input.mediaType === "application/pdf"
    const body = text ?
      Buffer.from(
        // OCR providers read images only. Render the first page with the consented PDF provider.
        yield* recognize(pdf ? yield* preview("pdf", bytes) : bytes, {
          actor: { owner: access.owner, apps: [access.app], fresh: false, trace },
          app: access.app,
          profile: yield* Config.NonEmptyString("UPLOAD_OCR_PROFILE").pipe(Config.withDefault("ocr")),
          key
        })
      ) :
      yield* preview(kind === "pdf" || (kind === "derivative" && pdf) ? "pdf" : "thumbnail", bytes)
    if (!input.collectionId) return yield* new Invalid()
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
    const sendsOutput = kind !== "metadata" && kind !== "scan" && (yield* scanProvider) === "managed"
    const rendersPdf = kind === "ocr" && input.mediaType === "application/pdf" &&
      external.includes(yield* pdfProvider)
    if (!consent && (sendsOutput || rendersPdf || external.includes(implementation))) return yield* new Forbidden()
    const { tx } = call
    const now = yield* Clock.currentTimeMillis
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
    // Attempts fence expired workers. Never hold a transaction open for the processor.
    const [lease] = yield* tx.insert(processingJobs).values({ ...fields, state: "running" })
      .onConflictDoUpdate({
        target: [processingJobs.objectId, processingJobs.kind, processingJobs.implementation],
        set: { state: "running", consent, updatedAt: now, attempts: sql`${processingJobs.attempts} + 1` },
        setWhere: sql`(${processingJobs.state} = 'retry' and ${processingJobs.updatedAt} <= ${now - 1000}) or
          (${processingJobs.state} = 'running' and ${processingJobs.updatedAt} <= ${now - 660000})`
      }).returning()

    if (!lease) {
      const [job] = yield* tx.select().from(processingJobs).where(
        and(
          eq(processingJobs.objectId, input.id),
          eq(processingJobs.kind, kind),
          eq(processingJobs.implementation, implementation)
        )
      )
      const { id, attempts, units, output, state } = job

      return Effect.succeed({
        id,
        implementation,
        attempts,
        units,
        state: state === "running" ? "retry" as const : state,
        output
      })
    }

    const { id, attempts, units } = lease
    const current = and(
      eq(processingJobs.id, id),
      eq(processingJobs.attempts, attempts),
      eq(processingJobs.state, "running")
    )
    const scoped: Access = {
      ...access,
      check: Effect.fnUntraced(function*(transaction, mode, bytes) {
        yield* access.check(transaction, mode, bytes)
        const [active] = yield* transaction.select({ id: processingJobs.id }).from(processingJobs).where(current).for(
          "share"
        )

        if (!active) return yield* new Conflict()
      })
    }
    const check = Effect.fnUntraced(function*(transaction: Transaction) {
      yield* scoped.check(transaction, "use", units)

      if (!(yield* lookup(transaction, access, input.id, yield* Clock.currentTimeMillis))) return yield* new Missing()
    })
    const trace = call.traceId

    return Effect.gen(function*() {
      const db = yield* Database
      const outcome = yield* Effect.result(
        Effect.gen(function*() {
          yield* db.transaction(check)

          return yield* perform(trace, scoped, input, kind, id)
        }).pipe(
          Effect.timeout("10 minutes"),
          slots.withPermitsIfAvailable(1),
          Effect.map((value) =>
            Option.isSome(value)
              ? { state: "completed" as const, output: value.value }
              : { state: "busy" as const, output: null }
          ),
          Effect.catchTag("ProcessingError", (error) => Effect.gen(function*() {
            if (error.reason === "Infected") yield* mutate(scoped, input.id, "delete", scoped)
            return { state: error.reason === "Unavailable" ? "retry" as const : "rejected" as const, output: null }
          }))
        )
      )

      const result = outcome._tag === "Success" ? outcome.success : { state: "retry" as const, output: null }
      const busy = result.state === "busy"
      const state = busy ? "retry" : result.state === "retry" && attempts >= maxAttempts ? "rejected" : result.state
      // Returning the attempt keeps the fence: a stale worker never matches a row in the retry state.
      const recorded = busy ? attempts - 1 : attempts
      const updatedAt = yield* Clock.currentTimeMillis
      const [finished] = yield* db.transaction((transaction) => Effect.gen(function*() {
        if (state === "completed") yield* check(transaction)

        return yield* transaction.update(processingJobs).set({
          state,
          output: result.output,
          attempts: recorded,
          updatedAt
        }).where(current).returning({ id: processingJobs.id })
      }))
      if (!finished) return yield* new Conflict()
      if (outcome._tag === "Failure" && outcome.failure._tag !== "TimeoutError") {
        return yield* Effect.fail(outcome.failure)
      }

      return { id, implementation, attempts: recorded, units, state, output: result.output }
    })
  }
)
