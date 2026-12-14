/**
 * Resumable transfers and small inline attachments on the installed session.
 * @stability unstable
 * @since 0.0.1
 */
import { Capacity, type Collection, type Reservation, StoredFile, Transfer } from "@envoyos/sdk/Storage"
import { Effect, Schema } from "effect"
import { createHash } from "node:crypto"
import { InstalledSession, IssuerUnavailable } from "./Installed.ts"

/**
 * Grants follow immutable versions by default.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export { revoke, share } from "./Sharing.ts"

/**
 * Reserve a new transfer or resume one by retry key.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const reserve = Effect.fn("Storage.reserve")(function*(resource: string, input: typeof Reservation.Type) {
  const session = yield* InstalledSession
  return yield* session.invoke("storage.objects.reserve", resource, input).pipe(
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
  return yield* session.invoke("storage.objects.write", resource, { id, number }).pipe(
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
  const result = yield* session.invoke("storage.objects.publish", resource, { id, consent })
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
      yield* session.invoke("storage.objects.write", resource, { id: transfer.id, body: bytes.toString("base64") })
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
export const read = Effect.fn("Storage.read")(function*(resource: string, id: string) {
  const session = yield* InstalledSession
  const result = yield* session.invoke("storage.objects.read", resource, { id }).pipe(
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
export const remove = Effect.fn("Storage.remove")(function*(resource: string, id: string) {
  const session = yield* InstalledSession
  yield* session.invoke("storage.objects.delete", resource, { id })
})

/**
 * Set admission and expiry rules before populating a collection.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const configure = Effect.fn("Storage.configure")(function*(resource: string, policy: typeof Collection.Type) {
  const session = yield* InstalledSession
  yield* session.invoke("storage.objects.configure", resource, policy)
})

/**
 * Inspect the installation's quota without revealing provider locations.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const capacity = Effect.fn("Storage.capacity")(function*(resource: string) {
  const session = yield* InstalledSession
  return yield* session.invoke("storage.objects.read", resource, { capacity: true }).pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(Capacity))
  )
})

/**
 * Fetch a bounded chunk after a fresh access check. Check the assembled bytes against the returned file digest.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const readPart = Effect.fn("Storage.readPart")(function*(resource: string, id: string, offset: number) {
  const session = yield* InstalledSession
  const result = yield* session.invoke("storage.objects.read", resource, { id, offset }).pipe(
    Effect.flatMap(
      Schema.decodeUnknownEffect(Schema.Struct({ body: Schema.String, sha256: Schema.String, bytes: Schema.Int }))
    )
  )
  return { body: Buffer.from(result.body, "base64"), sha256: result.sha256, bytes: result.bytes }
})
