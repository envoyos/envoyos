/**
 * A clean queue for the durable run cases, and the two jobs they submit for the `alpha` fixture app.
 */
import { Database } from "@envoyos/database/Database"
import { owner } from "@envoyos/identity/passkeys/Schema"
import { OwnerId } from "@envoyos/sdk/Identifiers"
import { overrides, revisions } from "@envoyos/settings/Schema"
import { runs } from "@envoyos/workflows/Schema"
import { eq } from "drizzle-orm"
import { Effect } from "effect"
import { randomUUID } from "node:crypto"

import { asMigrator } from "./Migrator.ts"

/** The apps whose queued runs the cases reserve. */
export const apps = ["alpha"]

/**
 * Enrolls the singleton owner and empties the queue. The queue hands out every queued run of an app, and cases bind
 * the owner's integration setting, so each case starts with no runs and no setting of its own.
 */
export const enrollment = Effect.gen(function*() {
  const db = yield* Database

  yield* db.insert(owner).values({ id: OwnerId.make(randomUUID()) }).onConflictDoNothing()
  const [{ id: account }] = yield* db.select({ id: owner.id }).from(owner)
  yield* db.delete(runs)

  // The runtime role never deletes a setting revision, so the migrator clears them.
  yield* asMigrator(Effect.gen(function*() {
    const admin = yield* Database

    yield* admin.delete(overrides).where(eq(overrides.owner, account))
    yield* admin.delete(revisions).where(eq(revisions.owner, account))
  }))

  return { db, account }
})

/** A fresh submission of the fixture echo job. */
export const echo = (account: OwnerId) => ({
  app: "alpha",
  owner: account,
  job: "demo.echo",
  key: randomUUID(),
  input: { message: "Hello" }
})

/** A fresh submission of the fixture report job, which asks for approval before it publishes. */
export const report = (account: OwnerId) => ({
  app: "alpha",
  owner: account,
  job: "report.generate",
  key: randomUUID(),
  input: { resourceId: randomUUID() }
})
