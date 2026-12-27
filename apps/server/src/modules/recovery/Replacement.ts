/**
 * Recover the owner only in the cluster sealed by the portable archive reader.
 * @stability unstable
 * @since 0.0.1
 */
import { Database, withTransaction } from "@envoyos/database/Database"
import { CurrentActor, RequestContext } from "@envoyos/identity/Contract"
import { issueBootstrap } from "@envoyos/identity/passkeys/Owner"
import { applyPassword, provePassword } from "@envoyos/identity/passkeys/Password"
import { owner } from "@envoyos/identity/passkeys/Schema"
import { release } from "@envoyos/recovery/restore/Isolation"
import { inspect, quarantine } from "@envoyos/recovery/restore/Quarantine"
import { isolation } from "@envoyos/recovery/Schema"
import { and, eq, sql } from "drizzle-orm"
import { Clock, Effect, Redacted, Schema } from "effect"
import { randomUUID } from "node:crypto"

/**
 * Why owner replacement refused to start: this cluster is not the sealed restore of the named snapshot, or another
 * snapshot's recovery has not been released.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class ReplacementError extends Schema.TaggedError<ReplacementError>()("ReplacementError", {
  reason: Schema.Literals(["WrongCluster", "RecoveryPending"])
}) {}

const input = Schema.Struct({
  snapshot: Schema.String.check(Schema.isPattern(/^[a-f0-9]{64}$/)),
  username: Schema.NonEmptyString,
  password: Schema.NonEmptyString
})

/**
 * Replaces the owner login, only in an isolated cluster restored from the named snapshot.
 * @internal
 */
export const replaceOwner = Effect.fnUntraced(function*(request: Redacted.Redacted<unknown>) {
  const { snapshot, username, password } = yield* Schema.decodeUnknownEffect(input)(Redacted.value(request))
  const db = yield* Database
  const now = yield* Clock.currentTimeMillis
  const [host] = (yield* db.execute<{ enabled: boolean }>(sql`
    select current_setting('workspace.isolated_restore', true) = 'on'
      and current_setting('workspace.restored_from', true) = ${snapshot} as enabled
  `)).rows
  if (!host?.enabled) return yield* new ReplacementError({ reason: "WrongCluster" })

  const point = [
    snapshot.slice(0, 8),
    snapshot.slice(8, 12),
    snapshot.slice(12, 16),
    snapshot.slice(16, 20),
    snapshot.slice(20, 32)
  ].join("-")
  const [prior] = yield* db.select().from(isolation).where(eq(isolation.id, "installation"))
  if (!prior || prior.point !== point) {
    if (prior && prior.phase !== "released") return yield* new ReplacementError({ reason: "RecoveryPending" })
    const sealed = { point, phase: "sealed", changed: now } as const
    yield* db.insert(isolation).values({ id: "installation", ...sealed }).onConflictDoUpdate({
      target: isolation.id,
      set: sealed,
      setWhere: eq(isolation.phase, "released")
    })
  }

  if (prior?.point !== point || prior.phase === "sealed" || prior.phase === "quarantined") {
    yield* quarantine()
    yield* db.update(isolation).set({ phase: "restored", changed: now }).where(
      and(eq(isolation.point, point), eq(isolation.phase, "quarantined"))
    )
  }

  // An interrupted cutover must verify the same login before the private cluster can open.
  const enrolled = (yield* inspect()).ownerEnrolled
  const secret = enrolled ? undefined : Redacted.value(yield* issueBootstrap())
  // Each proof hashes outside its transaction. The login proof reads the hash that the restore step wrote.
  const enroll = (input: unknown) =>
    provePassword(input).pipe(Effect.flatMap((proof) =>
      withTransaction(applyPassword(proof)).pipe(
        Effect.provideService(CurrentActor, undefined),
        Effect.provideService(RequestContext, { now, origin: "recovery", traceId: randomUUID(), apps: [] })
      )
    ))
  if (secret) {
    // A first-start snapshot may predate creation of the singleton owner row.
    yield* db.update(owner).set({ setupMode: "recovery" })
    yield* enroll({ mode: "restore", username, password, secret })
  }
  yield* enroll({ mode: "login", username, password })

  const report = yield* inspect()
  if (prior?.point !== point || prior.phase !== "released") yield* release(point, report.counts.workflows)
  return report.counts
})
