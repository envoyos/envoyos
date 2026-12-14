/**
 * Manage expiring file grants from an installed application.
 * @stability unstable
 * @since 0.0.1
 */
import { type Grant, Link } from "@envoyos/sdk/Sharing"
import { Effect, Schema } from "effect"
import { InstalledSession } from "./Installed.ts"

/**
 * Create an expiring link or grant to a named guest. Recipients may retain downloads.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const share = Effect.fn("Storage.share")(function*(resource: string, id: string, options: typeof Grant.Type) {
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
export const revoke = Effect.fn("Storage.revoke")(function*(resource: string, id: string) {
  const session = yield* InstalledSession
  yield* session.invoke("storage.objects.share", resource, { revoke: id })
})
