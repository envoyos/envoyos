/**
 * Installed file handoffs. A sender hands one of its files to an app the owner linked it with, and that app adopts
 * the file into its own collection as a copy the sender cannot see.
 * @stability unstable
 * @since 0.0.1
 */
import { peer } from "@envoyos/applications/Links"
import type { Installation } from "@envoyos/applications/Registry"
import { blocked } from "@envoyos/database/Capabilities"
import { CurrentTransaction, Database } from "@envoyos/database/Database"
import { Forbidden, Missing } from "@envoyos/sdk/Errors"
import { InstallationId, type ObjectId, type OwnerId } from "@envoyos/sdk/Identifiers"
import type { Adoption } from "@envoyos/sdk/Storage"
import type { Access } from "@envoyos/storage/Contract"
import { admit, duplicate, issue, open, settle, spend } from "@envoyos/storage/Handoffs"
import { lookup } from "@envoyos/storage/Objects"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { Clock, Effect } from "effect"

/**
 * Issues a token that lets the app `to` names adopt `objectId` once. Fails `Forbidden` unless the owner granted a
 * link between the two running apps. The caller has checked that the file is the sender's.
 * @internal
 */
export const handOff = Effect.fnUntraced(function*(
  installation: Installation,
  owner: OwnerId,
  objectId: ObjectId,
  to: string,
  now: number
) {
  const tx = yield* CurrentTransaction

  const recipient = yield* peer(installation, { slug: to })
  if (!recipient) return yield* new Forbidden()

  return yield* issue(tx, { app: installation.id, owner, objectId, recipient: recipient.id, now })
})

/**
 * Spends a token addressed to `installation` and returns the provider work that copies the file into `collection`.
 * The token, the link and the recipient's quota are checked before the token is spent, so a refused adoption leaves
 * it usable. The copy goes to a new key of the recipient, and the object is recorded in a second transaction that
 * checks the installation, the link and the quota again. Fails `Forbidden` for a token that is unknown, used,
 * expired or for another app or owner, and when the link is gone. Fails `Missing` when the sender deleted the file.
 * @internal
 */
export const adopt = Effect.fnUntraced(function*(
  installation: Installation,
  access: Access,
  collection: string,
  input: typeof Adoption.Type,
  now: number
) {
  const tx = yield* CurrentTransaction
  const { owner } = access
  const app = installation.id

  const handoff = yield* open(tx, input.token, { recipient: app, owner, now })
  const sender = yield* peer(installation, { id: InstallationId.make(handoff.app) })
  if (!sender || (yield* blocked(tx, "storage", [sender.id]))) return yield* new Forbidden()

  const source = yield* lookup(tx, { app: sender.id, owner }, handoff.objectId, now)
  if (!source) return yield* new Missing()

  const scope = { app, owner, collectionId: collection }
  yield* admit(tx, scope, source)
  yield* spend(tx, handoff.digest, now)

  return Effect.gen(function*() {
    const db = yield* Database
    const provider = yield* StorageProvider
    const { location } = source

    const key = yield* duplicate(app, source)
    const { object, unused } = yield* db.transaction((transaction) =>
      Effect.gen(function*() {
        const retention = yield* admit(transaction, scope, source)
        yield* access.check(transaction, "use", 0)
        if (!(yield* peer(installation, { id: sender.id }))) return yield* new Forbidden()

        const settled = yield* Clock.currentTimeMillis
        return yield* settle(transaction, {
          ...scope,
          location,
          key,
          name: input.name ?? source.name,
          mediaType: source.mediaType,
          bytes: source.bytes,
          sha256: source.sha256,
          expiresAt: retention ? settled + retention : null,
          now: settled
        })
      }).pipe(Effect.provideService(CurrentTransaction, transaction))
    ).pipe(Effect.tapError(() => provider.remove(location, key)))

    if (unused) yield* provider.remove(location, key)

    const { id, name, mediaType, bytes, sha256, version } = object
    return { id, name, mediaType, bytes, sha256, version }
  })
})
