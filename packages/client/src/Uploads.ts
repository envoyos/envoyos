/// <reference lib="dom" />

/**
 * Resumable browser uploads with local checkpoints.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { signedLink, uploadAttempt } from "@envoyos/api/Transfers"
import { sha256 } from "@noble/hashes/sha2.js"
import { bytesToHex } from "@noble/hashes/utils.js"
import * as Effect from "effect/Effect"
import { FetchHttpClient, HttpBody, HttpClient, HttpClientRequest } from "effect/http"
import * as Option from "effect/Option"
import * as Schedule from "effect/Schedule"
import * as Schema from "effect/Schema"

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
  status: Schema.optional(Schema.Number),
  code: Schema.optional(Schema.String)
}) {}

const failureTag = Schema.decodeUnknownOption(Schema.Struct({ _tag: Schema.String }))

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
  readonly previousId?: string
  readonly sourceId?: string
  readonly variant?: string
  readonly collectionId?: string
  readonly temporary?: boolean
}

const completed = Schema.Struct({ id: Schema.String })
const aborted = Schema.Struct({ ok: Schema.Literal(true) })

const request = Effect.fnUntraced(
  function*(message: HttpClientRequest.HttpClientRequest, credentials: "omit" | "include") {
    // Signed part URLs must never enter tracing or receive application credentials.
    const response = yield* HttpClient.execute(message).pipe(
      Effect.provideService(HttpClient.TracerDisabledWhen, () => true),
      Effect.provideService(FetchHttpClient.RequestInit, {
        credentials,
        referrerPolicy: "no-referrer",
        redirect: "error"
      }),
      Effect.provide(FetchHttpClient.layer),
      Effect.mapError(() => new UploadError({ reason: "network" }))
    )

    if (response.status === 429) {
      const seconds = Number(response.headers["retry-after"])

      if (seconds > 0 && seconds <= 60) yield* Effect.sleep(seconds * 1000)
    }

    if (response.status < 200 || response.status >= 300) {
      // Signed part responses come from the object store and carry no tag.
      const body = yield* response.json.pipe(Effect.timeout("5 seconds"), Effect.option)
      const code = Option.flatMap(body, failureTag).pipe(Option.map((failure) => failure._tag), Option.getOrUndefined)
      return yield* new UploadError({ reason: "response", status: response.status, code })
    }

    return response
  }
)

const command = <A>(options: UploadOptions, schema: Schema.Codec<A>, path: string, body?: unknown) => {
  const auth = options.authorization
  const url = options.base + "/uploads" + path
  const message = body === undefined
    ? HttpClientRequest.get(url)
    : HttpClientRequest.post(url).pipe(HttpClientRequest.bodyJsonUnsafe(body))
  const authorized = "csrf" in auth
    ? HttpClientRequest.setHeader(message, "X-CSRF", auth.csrf)
    : HttpClientRequest.setHeader(message, "X-Share", auth.share)

  return request(authorized, "include").pipe(
    Effect.flatMap((response) => response.json),
    Effect.catchTag("HttpClientError", () => Effect.fail(new UploadError({ reason: "network" }))),
    Effect.flatMap(Schema.decodeUnknownEffect(schema)),
    Effect.catchTag("SchemaError", () => Effect.fail(new UploadError({ reason: "response" }))),
    Effect.timeout(path.endsWith("/complete") ? "1 hour" : "2 minutes"),
    Effect.catchTag("TimeoutError", () => Effect.fail(new UploadError({ reason: "network" })))
  )
}

const retry = (signedPart = false) => <A>(effect: Effect.Effect<A, UploadError>) => Effect.retry(effect, {
  times: 3,
  schedule: Schedule.exponential("250 millis"),
  while: ({ reason, status }: UploadError) =>
    reason === "network" || status === 408 || status === 429 || (status !== undefined && status >= 500)
    || (signedPart && status === 403)
})

const checksum = Effect.fnUntraced(function*(file: File) {
  const hash = sha256.create()
  const chunk = 1024 * 1024

  for (let start = 0; start < file.size; start += chunk) {
    const bytes = yield* Effect.tryPromise({
      try: () => file.slice(start, start + chunk).arrayBuffer(),
      catch: () => new UploadError({ reason: "file" })
    })
    hash.update(new Uint8Array(bytes))
  }

  return bytesToHex(hash.digest())
})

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
  reserve: () => Effect.Effect<typeof uploadAttempt.Type, UploadError>
) {
  const saved = yield* pendingUpload(options)
  const resumed = saved
    ? yield* command(options, uploadAttempt, "/" + encodeURIComponent(saved)).pipe(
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

  const path = "/" + encodeURIComponent(id)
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
    const { url } = yield* command(options, signedLink, path + "/sign", { number })
    yield* request(HttpClientRequest.put(url, { body: HttpBody.raw(body) }), "omit").pipe(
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
  const result = yield* command(options, completed, path + "/complete", {}).pipe(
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
 * reservation once.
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
    command(options, uploadAttempt, "", {
      ...destination,
      key: crypto.randomUUID(),
      name: file.name,
      mediaType: file.type || "application/octet-stream",
      bytes: file.size,
      sha256: digest
    }).pipe(retry())

  const first = yield* transfer(file, options, digest, reserve)
  if (first !== "gone") return first

  const second = yield* transfer(file, options, digest, reserve)
  if (second === "gone") return yield* new UploadError({ reason: "expired" })

  return second
})

/**
 * Aborts the saved reservation and clears its slot. Interrupt the transfer first.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const abortUpload = Effect.fnUntraced(function*(options: UploadOptions) {
  const id = yield* pendingUpload(options)
  if (!id) return

  yield* command(options, aborted, "/" + encodeURIComponent(id) + "/abort", {}).pipe(retry())
  yield* forgetUpload(options, id)
})
