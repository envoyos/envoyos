/**
 * The installation database holds the first-owner setup deadline across restarts.
 * @stability unstable
 * @since 0.0.1
 */
import { opaqueToken } from "@envoyos/crypto/Random"
import { Database } from "@envoyos/database/Database"
import { Conflict, Forbidden } from "@envoyos/sdk/Errors"
import { OwnerId } from "@envoyos/sdk/Identifiers"
import { and, eq, isNotNull, ne } from "drizzle-orm"
import { Clock, Config, Effect } from "effect"
import { randomUUID } from "node:crypto"

import { owner } from "./Schema.ts"

const mode = Config.Literals(["browser", "protected"], "OWNER_SETUP_MODE").pipe(
  Config.withDefault("protected" as const)
)
const duration = 10 * 60_000

/**
 * Start once on an empty database. Switching to protected mode revokes pending browser challenges.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const initializeSetup = Effect.gen(function*() {
  const db = yield* Database
  const setupMode = yield* mode
  const now = yield* Clock.currentTimeMillis
  const expiresAt = setupMode === "browser" ? now + duration : 0

  // The random generation binds each pending passkey to this window. It never leaves the server.
  yield* db.insert(owner).values({
    id: OwnerId.make(randomUUID()),
    bootstrap: opaqueToken(),
    setupMode,
    expiresAt
  }).onConflictDoNothing({ target: owner.singleton })

  if (setupMode === "protected") {
    yield* db.update(owner).set({ bootstrap: opaqueToken(), expiresAt: 0, setupMode }).where(
      and(isNotNull(owner.bootstrap), eq(owner.setupMode, "browser"))
    )
  }
})

/**
 * A host administrator can replace an expired window. Recovery always requires a private secret.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const reopenSetup = Effect.gen(function*() {
  if ((yield* mode) !== "browser" || (yield* Config.String("ROLE").pipe(Config.withDefault("all"))) === "recovery") {
    return yield* new Forbidden()
  }

  const db = yield* Database
  const now = yield* Clock.currentTimeMillis
  const [opened] = yield* db.update(owner).set({
    bootstrap: opaqueToken(),
    setupMode: "browser",
    expiresAt: now + duration
  }).where(and(isNotNull(owner.bootstrap), ne(owner.setupMode, "recovery"))).returning({ id: owner.id })

  // An owner is already enrolled, or recovery holds the window.
  if (!opened) return yield* new Conflict()
})
