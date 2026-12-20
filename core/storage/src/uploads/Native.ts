/**
 * Product-owned objects participate in the same limit as managed uploads.
 *
 * @stability experimental
 * @since 0.0.1
 */
import { blocked } from "@envoyos/database/Capabilities"
import type { Database } from "@envoyos/database/Database"
import { capacity } from "@envoyos/limits/Policy"
import { Forbidden } from "@envoyos/sdk/Errors"
import type { PrincipalId } from "@envoyos/sdk/Identifiers"
import { and, eq } from "drizzle-orm"
import { Effect, Schema } from "effect"

import { lockQuota, usage } from "./Quota.ts"
import { nativeObjects } from "./Schema.ts"

/**
 * @category errors
 * @stability experimental
 * @since 0.0.1
 */
export class NativeQuotaExceeded extends Schema.TaggedError<NativeQuotaExceeded>()("NativeQuotaExceeded", {}) {}

/**
 * Serialize writes, replacements and deletes with managed uploads.
 * Hold the owner's lock until storage acknowledges the mutation so a failed write rolls back its charge.
 *
 * @category operations
 * @stability experimental
 * @since 0.0.1
 */
export const charge = Effect.fnUntraced(function*<A, E>(
  db: Database["Service"],
  target: { readonly app: string; readonly owner: PrincipalId; readonly key: string },
  next: { readonly bytes: number } | null,
  write: Effect.Effect<A, E>
) {
  return yield* db.transaction((tx) => Effect.gen(function*() {
    const { app, owner, key } = target
    const limit = yield* lockQuota(tx, app, owner)
    const scope = and(eq(nativeObjects.app, app), eq(nativeObjects.owner, owner), eq(nativeObjects.key, key))
    if (next === null) {
      yield* tx.delete(nativeObjects).where(scope)
      return yield* write
    }

    if (yield* blocked(tx, "storage", [app])) return yield* new Forbidden()
    const [previous] = yield* tx.select().from(nativeObjects).where(scope)
    const extra = next.bytes - (previous?.bytes ?? 0)

    if (extra > 0) {
      const { stored, reserved } = yield* usage(tx, app, owner)
      if (capacity({ scope: app, unit: "bytes", limit, settled: stored, held: reserved }, extra).blocked) {
        return yield* new NativeQuotaExceeded()
      }
    }

    yield* tx.insert(nativeObjects).values({ ...target, ...next }).onConflictDoUpdate({
      target: [nativeObjects.app, nativeObjects.owner, nativeObjects.key],
      set: next
    })
    return yield* write
  }))
})
