/// <reference lib="dom" />

/**
 * Resumable browser uploads with local checkpoints.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { operationErrors } from "@envoyos/api/Contract"
import { shareStorage, storageGroup } from "@envoyos/api/Storage"
import type { uploadAttempt } from "@envoyos/api/Transfers"
import { Forbidden, QuotaExceeded, RateLimited, Unauthorized, UploadRejected } from "@envoyos/sdk/Errors"
import type { ObjectId } from "@envoyos/sdk/Identifiers"
import * as Effect from "effect/Effect"
import { FetchHttpClient, HttpBody, HttpClient, HttpClientError, HttpClientRequest } from "effect/http"
import { HttpApiClient } from "effect/http-api"
import * as Schedule from "effect/Schedule"
import * as Schema from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"

import { digest } from "./UploadDigest.ts"

/**
 * Transfer failure with an optional response status and a safe reason. `code` is the server's error tag when the
 * response carried one, such as `QuotaExceeded` or `Unscannable`.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class UploadError extends Schema.TaggedError<UploadError>()("UploadError", {
  reason: Schema.Literals(["network", "response", "file", "mismatch", "storage", "expired"]),
  status: Schema.optionalKey(Schema.Number),
  code: Schema.optionalKey(Schema.String)
}) {}

/**
 * Byte counts distinguish transferred bytes from verified bytes.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface UploadProgress {
  readonly phase: "hashing" | "uploading" | "verifying" | "complete"
  readonly transferred: number
  readonly verified: number
  readonly expiresAt?: number
}

/**
 * Authorization, checkpoint slot and concurrency for one transfer.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface UploadOptions {
  readonly base: string
  readonly authorization: { readonly csrf: string } | { readonly share: string }
  readonly slot: string
  readonly concurrency?: number
  readonly onProgress?: (progress: UploadProgress) => void
}

/**
 * Version, derivative and collection links for the new object.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Destination {
  readonly previousId?: ObjectId
  readonly sourceId?: ObjectId
  readonly variant?: string
  readonly collectionId?: string
  readonly temporary?: boolean
}

const fetchOptions = <A, E, R>(effect: Effect.Effect<A, E, R>, credentials: "omit" | "include") =>
  effect.pipe(
    Effect.provideService(HttpClient.TracerDisabledWhen, () => true),
    Effect.provideService(FetchHttpClient.RequestInit, {
      credentials,
      referrerPolicy: "no-referrer",
      redirect: "error"
    })
  )

// Signed part URLs must never enter tracing or receive application credentials.
const sendPart = Effect.fnUntraced(function*(url: string, body: Blob) {
  const response = yield* HttpClient.put(url, { body: HttpBody.raw(body) }).pipe(
    (effect) => fetchOptions(effect, "omit"),
    Effect.mapError(() => new UploadError({ reason: "network" }))
  )

  if (response.status === 429) {
    const seconds = Number(response.headers["retry-after"])

    if (seconds > 0 && seconds <= 60) yield* Effect.sleep(seconds * 1000)
  }

  // The object store answers without a tag.
  if (response.status < 200 || response.status >= 300) {
    return yield* new UploadError({ reason: "response", status: response.status })
  }
})

const declared = [...operationErrors, Unauthorized, Forbidden, UploadRejected, QuotaExceeded]

const rejected = Effect.fnUntraced(function*(error: unknown) {
  if (error instanceof RateLimited && error.retryAfter !== undefined && error.retryAfter <= 60) {
    yield* Effect.sleep(error.retryAfter * 1000)
  }

  for (const schema of declared) {
    if (error instanceof schema) {
      const status = SchemaAST.resolve(schema.ast)?.httpApiStatus

      return yield* new UploadError({
        reason: "response",
        code: error._tag,
        ...(typeof status === "number" ? { status } : {})
      })
    }
  }

  if (HttpClientError.isHttpClientError(error) && error.response !== undefined) {
    return yield* new UploadError({ reason: "response", status: error.response.status })
  }

  if (Schema.isSchemaError(error)) return yield* new UploadError({ reason: "response" })

  return yield* new UploadError({ reason: "network" })
})

const storageClient = (options: UploadOptions) => {
  const auth = options.authorization
  const transformClient = HttpClient.mapRequest((message: HttpClientRequest.HttpClientRequest) =>
    "csrf" in auth
      ? HttpClientRequest.setHeader(message, "x-csrf", auth.csrf)
      : HttpClientRequest.setHeader(message, "x-share", auth.share)
  )

  // Both groups declare the same endpoints. The base URL already names the application or the share host.
  return HttpApiClient.fromGroup("csrf" in auth ? storageGroup("application") : shareStorage, {
    baseUrl: options.base,
    transformClient
  })
}

type StorageClient = Effect.Success<ReturnType<typeof storageClient>>

const command = <A, E>(
  options: UploadOptions,
  call: (client: StorageClient) => Effect.Effect<A, E, HttpClient.HttpClient>,
  timeout: "2 minutes" | "1 hour" = "2 minutes"
) =>
  storageClient(options).pipe(
    Effect.flatMap(call),
    (effect) => fetchOptions(effect, "include"),
    Effect.catch(rejected),
    Effect.timeout(timeout),
    Effect.catchTag("TimeoutError", () => Effect.fail(new UploadError({ reason: "network" })))
  )

const retry = (signedPart = false) => <A, R>(effect: Effect.Effect<A, UploadError, R>) => Effect.retry(effect, {
  times: 3,
  schedule: Schedule.exponential("250 millis"),
  while: ({ reason, status }: UploadError) =>
    reason === "network" || status === 408 || status === 429 || (status !== undefined && status >= 500)
    || (signedPart && status === 403)
})

// Vite bundles the worker from this exact `new Worker(new URL(...))` form and resolves `.js` to the `.ts` source. The
// compiled package finds `UploadDigest.worker.js` beside this file.
const hashInWorker = (file: File) =>
  Effect.acquireUseRelease(
    Effect.try({
      try: () => new Worker(new URL("./UploadDigest.worker.js", import.meta.url), { type: "module" }),
      catch: () => new UploadError({ reason: "file" })
    }),
    (worker) =>
      Effect.callback<string, UploadError>((resume) => {
        const failed = () => resume(Effect.fail(new UploadError({ reason: "file" })))

        worker.onmessage = ({ data }: MessageEvent<unknown>) =>
          typeof data === "string" ? resume(Effect.succeed(data)) : failed()
        worker.onerror = failed
        worker.onmessageerror = failed
        worker.postMessage(file)
      }),
    (worker) => Effect.sync(() => worker.terminate())
  )

// Hashing a large file on the page blocks it for seconds. When the browser or the page's policy refuses the worker,
// or the worker fails, the page hashes inline.
const checksum = (file: File) =>
  hashInWorker(file).pipe(
    Effect.catch(() => digest(file)),
    Effect.mapError(() => new UploadError({ reason: "file" }))
  )

const checkpoint = <A>(options: UploadOptions, access: (key: string) => A) =>
  Effect.try({
    try: () => access("workspace:upload:" + options.base + ":" + options.slot),
    catch: () => new UploadError({ reason: "storage" })
  })

/**
 * Read the current resume token for this slot.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const pendingUpload = (options: UploadOptions) => checkpoint(options, (key) => localStorage.getItem(key))

/**
 * Remove only the specified local checkpoint when a reservation is no longer accessible.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const forgetUpload = (options: UploadOptions, id: string) =>
  checkpoint(options, (key) => {
    if (localStorage.getItem(key) === id) localStorage.removeItem(key)
  })

// The server no longer holds this reservation for the caller: it is missing, foreign or already terminal.
const gone = (error: UploadError) =>
  error.reason === "response" &&
  (error.status === 401 || error.status === 404 || error.status === 410 ||
    (error.status === 409 && error.code === "Conflict"))

const transfer = Effect.fnUntraced(function*(
  file: File,
  options: UploadOptions,
  digest: string,
  reserve: () => Effect.Effect<typeof uploadAttempt.Type, UploadError, HttpClient.HttpClient>
) {
  const saved = yield* pendingUpload(options)
  const resumed = saved
    ? yield* command(options, (client) => client.status({ params: { id: saved } })).pipe(
      retry(),
      Effect.catchIf(gone, () => Effect.succeed(undefined))
    )
    : undefined
  const stale = saved !== null &&
    (resumed === undefined || (resumed.state !== "pending" && resumed.state !== "completed"))
  if (stale) yield* forgetUpload(options, saved)

  const session = resumed && !stale ? resumed : yield* reserve()

  if (session.sha256 !== digest || session.bytes !== file.size) {
    return yield* new UploadError({ reason: "mismatch" })
  }

  const { id, partSize, expiresAt } = session
  if (session.state === "completed") {
    yield* forgetUpload(options, id)
    options.onProgress?.({ phase: "complete", transferred: file.size, verified: file.size, expiresAt })
    return { id: session.objectId }
  }

  if (session.state !== "pending") {
    yield* forgetUpload(options, id)
    return yield* new UploadError({ reason: "expired" })
  }

  yield* checkpoint(options, (key) => localStorage.setItem(key, id))

  const received = new Set(session.received)
  const missing: Array<number> = []
  const parts = Math.max(1, Math.ceil(file.size / partSize))
  let transferred = 0

  for (let number = 1; number <= parts; number++) {
    if (received.has(number)) transferred += Math.min(partSize, file.size - (number - 1) * partSize)
    else missing.push(number)
  }

  const report = (phase: UploadProgress["phase"]) =>
    options.onProgress?.({ phase, transferred, verified: phase === "complete" ? file.size : 0, expiresAt })

  const send = Effect.fnUntraced(function*(number: number) {
    const body = file.slice((number - 1) * partSize, number * partSize)
    const { url } = yield* command(options, (client) => client.sign({ params: { id }, payload: { number } }))
    yield* sendPart(url, body).pipe(
      Effect.timeout("5 minutes"),
      Effect.catchTag("TimeoutError", () => Effect.fail(new UploadError({ reason: "network" })))
    )
    transferred += body.size
    report("uploading")
  })

  report("uploading")
  yield* Effect.forEach(missing, (number) => send(number).pipe(retry(true)), {
    concurrency: Math.min(6, Math.max(1, Math.floor(options.concurrency || 3))),
    discard: true
  })

  report("verifying")
  const result = yield* command(options, (client) => client.complete({ params: { id }, payload: {} }), "1 hour").pipe(
    retry(),
    Effect.catchIf(gone, () => Effect.succeed("gone" as const))
  )

  yield* forgetUpload(options, id)
  if (result === "gone") return result

  report("complete")
  return result
})

/**
 * Uploads and verifies a file. Use a separate slot for each transfer. Interrupt the fiber to pause and reuse the same
 * file and slot to resume. A saved reservation that is gone or has ended is forgotten, and the upload starts a new
 * reservation once. Requires an `HttpClient`, provided once by the caller's runtime.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const upload = Effect.fnUntraced(function*(file: File, options: UploadOptions, destination: Destination = {}) {
  options.onProgress?.({ phase: "hashing", transferred: 0, verified: 0 })
  const digest = yield* checksum(file)

  // Each reservation gets its own key, which stays the same across the retries of that request.
  const reserve = () =>
    command(options, (client) =>
      client.start({
        payload: {
          ...destination,
          key: crypto.randomUUID(),
          name: file.name,
          mediaType: file.type || "application/octet-stream",
          bytes: file.size,
          sha256: digest
        }
      })).pipe(retry())

  const first = yield* transfer(file, options, digest, reserve)
  if (first !== "gone") return first

  const second = yield* transfer(file, options, digest, reserve)
  if (second === "gone") return yield* new UploadError({ reason: "expired" })

  return second
})

/**
 * Aborts the saved reservation and clears its slot. Interrupt the transfer first. Requires an `HttpClient`.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const abortUpload = Effect.fnUntraced(function*(options: UploadOptions) {
  const id = yield* pendingUpload(options)
  if (!id) return

  yield* command(options, (client) => client.abort({ params: { id }, payload: {} })).pipe(retry())
  yield* forgetUpload(options, id)
})
