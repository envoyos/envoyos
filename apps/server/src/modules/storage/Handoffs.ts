/**
 * Installed file handoffs. A sender hands one of its files to an app the owner linked it with, and that app adopts
 * the file into its own collection as a copy the sender cannot see.
 * @stability unstable
 * @since 0.0.1
 */
import { filePeer } from "@envoyos/applications/Links"
import { active, type Installation } from "@envoyos/applications/Registry"
import { blocked } from "@envoyos/database/Capabilities"
import { CurrentTransaction, Database } from "@envoyos/database/Database"
import { Forbidden, Missing } from "@envoyos/sdk/Errors"
import { InstallationId, type ObjectId, type OwnerId } from "@envoyos/sdk/Identifiers"
import type { Adoption } from "@envoyos/sdk/Storage"
import { type Access, UploadError } from "@envoyos/storage/Contract"
import { admit, duplicate, issue, open, settle, spend } from "@envoyos/storage/Handoffs"
import { lookup } from "@envoyos/storage/Objects"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { writeLocation } from "@envoyos/storage/uploads/Reservation"
import { Clock, Effect } from "effect"

/**
 * Issues a token that lets the app `to` names adopt `objectId` once. Fails `Forbidden` unless the owner granted that
 * app a `files` link to this one and both are running. The caller has checked that the file is the sender's.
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

  const recipient = yield* filePeer(installation, { slug: to }, "sends")
  if (!recipient) return yield* new Forbidden()

  return yield* issue(tx, { app: installation.id, owner, objectId, recipient: recipient.id, now })
})

// The sending installation while it may still hand the file over. A file the owner sent through a Home intent needs no
// link, since picking the recipient was the owner's consent for that one file.
const sender = Effect.fnUntraced(
  function*(installation: Installation, handoff: { app: string; intent: string | null }) {
    const tx = yield* CurrentTransaction
    if (!handoff.intent) return yield* filePeer(installation, { id: InstallationId.make(handoff.app) }, "receives")

    const found = yield* active(handoff.app).pipe(Effect.catchTag("Missing", () => Effect.succeed(undefined)))
    if (!found || found.restoring || (yield* blocked(tx, "apps", [installation.id, found.id]))) return undefined

    return found
  }
)

/**
 * Spends a handoff addressed to `installation`, named by its token or by the Home intent that sent it, and returns the provider work that copies the file into `collection`.
 * The token, the link and the recipient's quota are checked first. The copy goes to a new key of the recipient, and
 * a second transaction checks the token, the installation, the link and the quota again, then spends the token and
 * records the object, so any failed adoption leaves the token usable. A file sent through a Home intent needs no link,
 * only a running sender. Fails `Forbidden` for a token that is unknown, used, expired or for another app or owner, and
 * when the `files` link is gone. Fails `Missing` when the sender deleted the file.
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

  const from = "token" in input ? { token: input.token } : { intent: input.intent }
  const handoff = yield* open(tx, from, { recipient: app, owner, now })
  const origin = yield* sender(installation, handoff)
  if (!origin || (yield* blocked(tx, "storage", [origin.id]))) return yield* new Forbidden()

  const source = yield* lookup(tx, { app: origin.id, owner }, handoff.objectId, now)
  if (!source) return yield* new Missing()

  const scope = { app, owner, collectionId: collection }
  yield* admit(tx, scope, source)
  const location = yield* writeLocation(tx)

  return Effect.gen(function*() {
    const db = yield* Database
    const provider = yield* StorageProvider

    // The copy goes where new files go, so it never lands on a location a placement move is draining.
    const key = yield* duplicate(app, source, location)
    const { object, unused } = yield* db.transaction((transaction) =>
      Effect.gen(function*() {
        const settled = yield* Clock.currentTimeMillis

        // The token is spent only in the transaction that records the copy, so a failure before it leaves the token
        // usable. Of two concurrent adoptions, the second waits on this lock and fails `Forbidden`.
        yield* open(transaction, from, { recipient: app, owner, now: settled })
        if ((yield* writeLocation(transaction)) !== location) return yield* new UploadError({ reason: "Conflict" })
        const retention = yield* admit(transaction, scope, source)
        yield* access.check(transaction, "use", 0)
        if (!(yield* sender(installation, handoff))) return yield* new Forbidden()

        yield* spend(transaction, handoff.digest, settled)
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
