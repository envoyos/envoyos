/**
 * A fresh workspace owner for each database test case.
 */
import { Database } from "@envoyos/database/Database"
import { owner } from "@envoyos/identity/passkeys/Schema"
import { OwnerId } from "@envoyos/sdk/Identifiers"
import { Effect } from "effect"
import { randomUUID } from "node:crypto"

/**
 * Makes a new owner the workspace's single owner and returns its id and a fresh owner actor.
 *
 * The owner table holds one row, so this replaces the previous case's owner instead of adding one. Owner-scoped
 * state, such as queued runs, rules, inbox items and daily caps, is keyed by the owner id, so the previous case's rows
 * stay in the database but never match this owner. Work that runs across owners, such as `tick` or `expire`, still sees
 * them.
 */
export const freshOwner = Effect.gen(function*() {
  const db = yield* Database
  const id = OwnerId.make(randomUUID())

  yield* db.insert(owner).values({ id }).onConflictDoUpdate({
    target: owner.singleton,
    set: {
      id,
      bootstrap: null,
      setupMode: "protected",
      username: null,
      passwordHash: null,
      workspaceName: null,
      displayName: null,
      avatar: null,
      expiresAt: null
    }
  })

  return { id, actor: { kind: "owner", id, fresh: true } as const }
})
