/**
 * Manage expiring file grants from an installed application.
 * @stability unstable
 * @since 0.0.1
 */
import { type DocumentGrant, DocumentShares, type Grant, Link } from "@envoyos/sdk/Sharing"
import { Effect, Schema } from "effect"

import { InstalledSession } from "./Installed.ts"

/**
 * Create an expiring link or grant to a named guest. Recipients may retain downloads.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const share = Effect.fn("Sharing.share")(function*(resource: string, id: string, options: typeof Grant.Type) {
  const session = yield* InstalledSession
  return yield* session.invoke("storage.objects.share", resource, { id, options }).pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(Link))
  )
})

/**
 * Stop future redemption and use of previously issued viewer sessions.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const revoke = Effect.fn("Sharing.revoke")(function*(resource: string, id: string) {
  const session = yield* InstalledSession
  yield* session.invoke("storage.objects.share", resource, { revoke: id })
})

/**
 * Publish the reviewed digest of one record. Keep the returned URL out of logs and analytics.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const publishDocument = Effect.fn("Sharing.publishDocument")(function*(
  resource: string,
  id: string,
  revision: string,
  options: typeof DocumentGrant.Type
) {
  const session = yield* InstalledSession
  const result = yield* session.invoke("sharing.documents", resource, { action: "publish", id, revision, options })
  return yield* Schema.decodeUnknownEffect(Schema.Struct({ ...Link.fields, url: Schema.String }))(result)
})

/**
 * Read the active links and comments for one source record. Link secrets cannot be recovered.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const listDocuments = Effect.fn("Sharing.listDocuments")(function*(resource: string, id: string) {
  const session = yield* InstalledSession
  return yield* session.invoke("sharing.documents", resource, { action: "list", id }).pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(DocumentShares))
  )
})

/**
 * Withdraw one grant belonging to this record and stop its open recipient sessions.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const revokeDocument = Effect.fn("Sharing.revokeDocument")(
  function*(resource: string, id: string, shareId: string) {
    const session = yield* InstalledSession
    yield* session.invoke("sharing.documents", resource, { action: "revoke", id, shareId })
  }
)

export { documentResolver } from "./DocumentResolver.ts"
