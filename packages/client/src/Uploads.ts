/// <reference lib="dom" />

/**
 * Resumable browser uploads with local checkpoints.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { signedLink as signed, uploadAttempt as attempt } from "@envoyos/api/Transfers"
import { sha256 } from "@noble/hashes/sha2.js"
import { bytesToHex } from "@noble/hashes/utils.js"
import * as Effect from "effect/Effect"
import * as Schedule from "effect/Schedule"
import * as Schema from "effect/Schema"

/**
 * Transfer failure with an optional response status and a safe reason.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class UploadError extends Schema.TaggedError<UploadError>()("UploadError", {
  reason: Schema.Literals(["network", "response", "file", "mismatch", "storage", "expired"]),
  status: Schema.optional(Schema.Number)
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
  readonly previousId?: string
  readonly sourceId?: string
  readonly variant?: string
  readonly collectionId?: string
  readonly temporary?: boolean
}

const completed = Schema.Struct({ id: Schema.String })
const aborted = Schema.Struct({ ok: Schema.Literal(true) })

const request = Effect.fnUntraced(function*(url: string, init: RequestInit) {
  const response = yield* Effect.tryPromise({
    try: (signal) => fetch(url, { ...init, signal, redirect: "error", referrerPolicy: "no-referrer" }),
    catch: () => new UploadError({ reason: "network" })
  })

  if (response.status === 429) {
    const seconds = Number(response.headers.get("retry-after"))
    if (seconds > 0 && seconds <= 60) yield* Effect.sleep(seconds * 1000)
  }

  if (!response.ok) {
    return yield* new UploadError({ reason: "response", status: response.status })
  }

  return response
})

const command = <A>(options: UploadOptions, schema: Schema.Codec<A>, path: string, body?: unknown) => {
  const auth = options.authorization
  const headers = new Headers()
  if ("csrf" in auth) headers.set("X-EnvoyOS-CSRF", auth.csrf)
  else headers.set("X-EnvoyOS-Share", auth.share)

  const init: RequestInit = { credentials: "include", headers }
  if (body !== undefined) {
    headers.set("Content-Type", "application/json")
    init.method = "POST"
    init.body = JSON.stringify(body)
  }

  return request(options.base + "/uploads" + path, init).pipe(
    Effect.flatMap((response) =>
      Effect.tryPromise({
        try: () => response.json(),
        catch: () => new UploadError({ reason: "network" })
      })
    ),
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
    try: () => access("envoyos:upload:" + options.base + ":" + options.slot),
    catch: () => new UploadError({ reason: "storage" })
  })

const forget = (options: UploadOptions, id: string) =>
  checkpoint(options, (key) => {
    if (localStorage.getItem(key) === id) localStorage.removeItem(key)
  })

/**
 * Uploads and verifies a file. Use a separate slot for each transfer. Interrupt the fiber to pause and reuse the same file and slot to resume.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const upload = Effect.fnUntraced(function*(file: File, options: UploadOptions, destination: Destination = {}) {
  options.onProgress?.({ phase: "hashing", transferred: 0, verified: 0 })
  const digest = yield* checksum(file)
  const saved = yield* checkpoint(options, (key) => localStorage.getItem(key))

  const session = yield* (saved
    ? command(options, attempt, "/" + encodeURIComponent(saved))
    : command(options, attempt, "", {
      ...destination,
      key: crypto.randomUUID(),
      name: file.name,
      mediaType: file.type || "application/octet-stream",
      bytes: file.size,
      sha256: digest
    })).pipe(retry())

  if (session.sha256 !== digest || session.bytes !== file.size) {
    return yield* new UploadError({ reason: "mismatch" })
  }

  const { id, partSize, expiresAt } = session
  if (session.state === "completed") {
    yield* forget(options, id)
    options.onProgress?.({ phase: "complete", transferred: file.size, verified: file.size, expiresAt })
    return { id: session.objectId }
  }

  if (session.state !== "pending") {
    yield* forget(options, id)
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
    const { url } = yield* command(options, signed, path + "/sign", { number })
    yield* request(url, { method: "PUT", credentials: "omit", body }).pipe(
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
  const result = yield* command(options, completed, path + "/complete", {}).pipe(retry())

  yield* forget(options, id)
  report("complete")
  return result
})

/**
 * Aborts the saved reservation and clears its slot. Interrupt the transfer first.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const abortUpload = Effect.fnUntraced(function*(options: UploadOptions) {
  const id = yield* checkpoint(options, (key) => localStorage.getItem(key))
  if (!id) return

  yield* command(options, aborted, "/" + encodeURIComponent(id) + "/abort", {}).pipe(retry())
  yield* forget(options, id)
})
