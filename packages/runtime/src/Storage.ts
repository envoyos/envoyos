/**
 * Resumable transfers and small inline attachments on the installed session.
 * @stability unstable
 * @since 0.0.1
 */
import type { ObjectId } from "@envoyos/sdk/Identifiers"
import {
  Capacity,
  type Collection,
  FilePage,
  type FileQuery,
  HandoffToken,
  type Reservation,
  SignedDownload,
  StorageFailure,
  StoredFile,
  Transfer
} from "@envoyos/sdk/Storage"
import { Effect, Schema, Stream } from "effect"
import { FetchHttpClient, HttpBody, HttpClient } from "effect/http"
import { createHash } from "node:crypto"

import { InstalledSession, IssuerUnavailable } from "./Installed.ts"

/**
 * Grants follow immutable versions by default.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export { revoke, share } from "./Sharing.ts"

const refusal = Schema.Struct({ storageFailure: StorageFailure.fields.reason })
const invoke = Effect.fnUntraced(
  function*(session: typeof InstalledSession.Service, operation: string, resource: string, payload: Schema.Json) {
    const value = yield* session.invoke(operation, resource, payload)
    if (Schema.is(refusal)(value)) return yield* new StorageFailure({ reason: value.storageFailure })
    return value
  }
)

/**
 * Reserve a new transfer or resume one by retry key.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const reserve = Effect.fn("Storage.reserve")(function*(resource: string, input: typeof Reservation.Type) {
  const session = yield* InstalledSession
  return yield* invoke(session, "storage.objects.reserve", resource, input).pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(Transfer))
  )
})

/**
 * Request a short-lived PUT URL for one missing part.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const sign = Effect.fn("Storage.sign")(function*(resource: string, id: string, number: number) {
  const session = yield* InstalledSession
  return yield* invoke(session, "storage.objects.write", resource, { id, number }).pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(Schema.Struct({ url: Schema.String })))
  )
})

/**
 * The immutable candidate failed its checksum or scan. Start a fresh reservation.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class UploadRejected extends Schema.TaggedError<UploadRejected>()("UploadRejected", {}) {}

/**
 * Verify and publish a completed upload once.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const publish = Effect.fn("Storage.publish")(function*(resource: string, id: string, consent = false) {
  const session = yield* InstalledSession
  const result = yield* invoke(session, "storage.objects.publish", resource, { id, consent })
  if (Schema.is(Schema.Struct({ rejected: Schema.Literal(true) }))(result)) return yield* new UploadRejected()
  return yield* Schema.decodeUnknownEffect(StoredFile)(result)
})

/**
 * Upload up to one MiB using the authenticated channel. Use reserve and sign for larger transfers.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const upload = Effect.fn("Storage.upload")(
  function*(
    resource: string,
    input: Omit<typeof Reservation.Type, "bytes" | "sha256"> & { body: Uint8Array; consent?: boolean }
  ) {
    const { body, consent, ...metadata } = input
    if (body.byteLength > 1024 ** 2) return yield* new AttachmentTooLarge()
    const session = yield* InstalledSession
    const bytes = Buffer.from(body)
    const transfer = yield* reserve(resource, {
      ...metadata,
      bytes: bytes.length,
      sha256: createHash("sha256").update(bytes).digest("hex")
    })
    if (transfer.state === "pending" && !transfer.received.length) {
      yield* invoke(session, "storage.objects.write", resource, { id: transfer.id, body: bytes.toString("base64") })
    }
    return yield* publish(resource, transfer.id, consent)
  }
)

/**
 * The small-file helper requires a multipart transfer for larger attachments.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class AttachmentTooLarge extends Schema.TaggedError<AttachmentTooLarge>()("AttachmentTooLarge", {}) {}

/**
 * Return verified bytes for one small attachment.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const read = Effect.fn("Storage.read")(function*(resource: string, id: ObjectId) {
  const session = yield* InstalledSession
  const result = yield* invoke(session, "storage.objects.read", resource, { id }).pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(Schema.Struct({ body: Schema.String, sha256: Schema.String })))
  )
  const bytes = Buffer.from(result.body, "base64")
  if (createHash("sha256").update(bytes).digest("hex") !== result.sha256) return yield* new IssuerUnavailable()
  return bytes
})

/**
 * Retire one version and its generated outputs.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const remove = Effect.fn("Storage.remove")(function*(resource: string, id: ObjectId) {
  const session = yield* InstalledSession
  yield* invoke(session, "storage.objects.delete", resource, { id })
})

/**
 * Set admission and expiry rules before populating a collection.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const configure = Effect.fn("Storage.configure")(function*(resource: string, policy: typeof Collection.Type) {
  const session = yield* InstalledSession
  yield* invoke(session, "storage.objects.configure", resource, policy)
})

/**
 * Inspect the installation's quota without revealing provider locations.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const capacity = Effect.fn("Storage.capacity")(function*(resource: string) {
  const session = yield* InstalledSession
  return yield* invoke(session, "storage.objects.read", resource, { capacity: true }).pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(Capacity))
  )
})

/**
 * Fetch a bounded chunk after a fresh access check. Check the assembled bytes against the returned file digest.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const readPart = Effect.fn("Storage.readPart")(function*(resource: string, id: ObjectId, offset: number) {
  const session = yield* InstalledSession
  const result = yield* invoke(session, "storage.objects.read", resource, { id, offset }).pipe(
    Effect.flatMap(
      Schema.decodeUnknownEffect(Schema.Struct({ body: Schema.String, sha256: Schema.String, bytes: Schema.Int }))
    )
  )
  return { body: Buffer.from(result.body, "base64"), sha256: result.sha256, bytes: result.bytes }
})

/**
 * Cancel a pending transfer and release the reservation. Repeating an abort is safe.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const abort = Effect.fn("Storage.abort")(function*(resource: string, id: string) {
  yield* invoke(yield* InstalledSession, "storage.objects.write", resource, { id, abort: true })
})

/**
 * Request a signed download for an immutable version. Access changes block new links.
 * Existing links remain bearer credentials for up to five minutes.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const download = Effect.fn("Storage.download")(function*(resource: string, id: ObjectId) {
  const value = yield* invoke(yield* InstalledSession, "storage.objects.read", resource, { id, download: true })
  return yield* Schema.decodeUnknownEffect(SignedDownload)(value)
})

/**
 * Page a collection newest first, up to `limit` files (default 100, at most 200). Pass the previous page's `next` as
 * `cursor`. `root` lists one file's versions and `source` its derivatives, each tagged with its `variant`.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const list = Effect.fn("Storage.list")(
  function*(resource: string, query: Partial<typeof FileQuery.Type> = {}) {
    const value = yield* invoke(yield* InstalledSession, "storage.objects.list", resource, { limit: 100, ...query })
    return yield* Schema.decodeUnknownEffect(FilePage)(value)
  }
)

/**
 * Request a signed download for a file's newest thumbnail, or `None` while it has none. The link is a bearer
 * credential like `download`.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const preview = Effect.fn("Storage.preview")(function*(resource: string, id: ObjectId) {
  const value = yield* invoke(yield* InstalledSession, "storage.objects.read", resource, { id, preview: true })
  return yield* Schema.decodeUnknownEffect(Schema.OptionFromNullOr(SignedDownload))(value)
})

/**
 * Hand one file version to the app with manifest id `to`, which must share a link with this app that the owner
 * granted. Returns a one-use token for that app only, valid for ten minutes. Give it to the recipient, which calls
 * `adopt`. Fails `AccessDenied` without a granted link.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const handoff = Effect.fn("Storage.handoff")(function*(resource: string, id: ObjectId, to: string) {
  const value = yield* invoke(yield* InstalledSession, "storage.objects.handoff", resource, { id, to })
  return yield* Schema.decodeUnknownEffect(HandoffToken)(value)
})

/**
 * Adopt a file another app handed to this one into a collection, as the first version of a new file under `name` or
 * the sender's name. Pass the handoff token, or `{ intent }` for the file of a Home intent `Delivery`. The copy counts
 * against this app's quota, and the sender cannot read it. Fails `AccessDenied` for a handoff that is used, expired
 * or meant for another app, and `StorageFailure` `QuotaExceeded` when the file does not fit. A failed adoption leaves
 * the handoff usable.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const adopt = Effect.fn("Storage.adopt")(function*(
  resource: string,
  from: string | { readonly intent: string },
  name?: string
) {
  const handoff = typeof from === "string" ? { token: from } : { intent: from.intent }
  const payload = name === undefined ? handoff : { ...handoff, name }
  const value = yield* invoke(yield* InstalledSession, "storage.objects.adopt", resource, payload)
  return yield* Schema.decodeUnknownEffect(StoredFile)(value)
})

/**
 * Stream a file of any size through a signed download, for a backend that cannot hold it in memory. A full read
 * checks the size and SHA-256 at the end and fails `Integrity` after the last chunk when either differs, so act on
 * the bytes only once the stream completes. `range` names inclusive byte offsets, clamped to the file, and is sent as
 * an HTTP `Range`. A ranged read checks its length but not the digest. A provider that ignores `Range` still sends
 * the whole file, which this read trims.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const readStream = (
  resource: string,
  id: ObjectId,
  range?: { readonly start: number; readonly end?: number | undefined }
) =>
  Stream.unwrap(Effect.gen(function*() {
    const signed = yield* download(resource, id)
    const start = range?.start ?? 0
    const end = Math.min(range?.end ?? signed.bytes - 1, signed.bytes - 1)
    if (range && (!Number.isSafeInteger(start) || start < 0 || start > end)) {
      return yield* new StorageFailure({ reason: "Invalid" })
    }

    const client = HttpClient.withScope(yield* HttpClient.HttpClient)
    // Never follow a redirect with private bytes or attach a provider URL to a trace.
    const response = yield* client.get(signed.url, range ? { headers: { range: "bytes=" + start + "-" + end } } : {})
      .pipe(
        Effect.provideService(HttpClient.TracerDisabledWhen, () => true),
        Effect.provideService(FetchHttpClient.RequestInit, { redirect: "error", credentials: "omit" }),
        Effect.timeout("120 seconds"),
        Effect.mapError(() => new StorageFailure({ reason: "Unavailable" }))
      )
    if (response.status === 401 || response.status === 403) return yield* new StorageFailure({ reason: "Expired" })
    if (response.status !== 200 && !(range && response.status === 206)) {
      return yield* new StorageFailure({ reason: "Unavailable" })
    }

    const body = response.stream.pipe(Stream.mapError(() => new StorageFailure({ reason: "Unavailable" })))
    const length = end - start + 1
    const hash = createHash("sha256")
    let received = 0
    let position = 0
    const bytes = response.status === 206 || start === 0 && end === signed.bytes - 1 ? body : body.pipe(
      Stream.map((chunk) => {
        const from = position
        position += chunk.length
        return chunk.subarray(Math.max(0, start - from), Math.max(0, end + 1 - from))
      }),
      Stream.takeUntil(() => position > end),
      Stream.filter((chunk) => chunk.length > 0)
    )
    const verified = Stream.suspend(() =>
      received === length && (range || hash.digest("hex") === signed.sha256)
        ? Stream.empty
        : Stream.fail(new StorageFailure({ reason: "Integrity" }))
    )

    return bytes.pipe(
      Stream.mapEffect((chunk) => {
        received += chunk.length
        if (received > length) return Effect.fail(new StorageFailure({ reason: "Integrity" }))
        if (!range) hash.update(chunk)
        return Effect.succeed(chunk)
      }),
      Stream.concat(verified)
    )
  }))

const sendPart = Effect.fnUntraced(
  function*(resource: string, id: string, number: number, body: Uint8Array<ArrayBuffer>) {
    const { url } = yield* sign(resource, id, number)
    const client = HttpClient.withScope(yield* HttpClient.HttpClient)
    // Never follow a redirect with private bytes or attach a provider URL to a trace.
    const status = yield* client.put(url, { body: HttpBody.uint8Array(body) }).pipe(
      Effect.map((response) => response.status),
      Effect.scoped,
      Effect.provideService(HttpClient.TracerDisabledWhen, () => true),
      Effect.provideService(FetchHttpClient.RequestInit, { redirect: "error", credentials: "omit" }),
      Effect.timeout("120 seconds"),
      Effect.mapError(() => new StorageFailure({ reason: "Unavailable" }))
    )
    if (status === 401 || status === 403) return yield* new StorageFailure({ reason: "Expired" })
    if (status < 200 || status >= 300) return yield* new StorageFailure({ reason: "Unavailable" })
  }
)

/**
 * Reserve quota, buffer one part at a time and verify the digest before publishing.
 * Replay the entire stream with the same key to resume after interruption. Already
 * received parts are hashed again locally and skipped on the wire. Abort abandoned work.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const uploadStream = Effect.fn("Storage.uploadStream")(function*<E, R>(
  resource: string,
  input: typeof Reservation.Type,
  source: Stream.Stream<Uint8Array, E, R>,
  consent = false
) {
  const transfer = yield* reserve(resource, input)
  if (transfer.state === "completed") return yield* publish(resource, transfer.id, consent)
  if (transfer.state !== "pending") {
    return yield* new StorageFailure({ reason: transfer.state === "expired" ? "Expired" : "Conflict" })
  }
  const { partSize, id } = transfer
  if (partSize <= 0 || partSize > 5 * 1024 ** 2 || transfer.bytes !== input.bytes || transfer.sha256 !== input.sha256) {
    return yield* new IssuerUnavailable()
  }

  const received = new Set(transfer.received)
  const hash = createHash("sha256")
  const buffer = new Uint8Array(Math.min(partSize, input.bytes))
  let total = 0
  let used = 0
  let part = 1
  const flush = Effect.gen(function*() {
    if (!received.has(part)) yield* sendPart(resource, id, part, buffer.subarray(0, used))
    part++
    used = 0
  })
  const reject = Effect.gen(function*() {
    yield* abort(resource, id)
    return yield* new StorageFailure({ reason: "Integrity" })
  })

  yield* Stream.runForEach(
    source,
    Effect.fnUntraced(function*(chunk) {
      total += chunk.length
      if (total > input.bytes) return yield* reject
      hash.update(chunk)
      let offset = 0
      while (offset < chunk.length) {
        const length = Math.min(buffer.length - used, chunk.length - offset)
        buffer.set(chunk.subarray(offset, offset + length), used)
        used += length
        offset += length
        if (used === buffer.length) yield* flush
      }
    })
  )

  if (total !== input.bytes || hash.digest("hex") !== input.sha256) return yield* reject
  if (used || !total) yield* flush
  return yield* publish(resource, id, consent)
})
