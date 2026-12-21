/**
 * Owner endpoints that read and change the retention policy.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { CurrentTransaction } from "@envoyos/database/Database"
import { retentionRuns } from "@envoyos/database/schema/Retention"
import { defaultRetention, RetentionPolicy } from "@envoyos/protocol/Retention"
import { readUncached } from "@envoyos/settings/Settings"
import { write } from "@envoyos/settings/Writes"
import { Effect, Schema } from "effect"

import { targets } from "./Targets.ts"

const day = 86_400_000

/**
 * The policy, its revision, the fixed windows and the last result of every registered target. A row for a target no
 * longer in the registry is left out.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const retentionStatus = Effect.fn("Retention.status")(function*() {
  const tx = yield* CurrentTransaction

  const setting = yield* readUncached("system", "", "retention")
  const policy = yield* Schema.decodeUnknownEffect(RetentionPolicy)(setting.value)
  const rows = yield* tx.select().from(retentionRuns).orderBy(retentionRuns.target)

  const fixed = targets.flatMap(({ name, category }) =>
    typeof category === "number" ? [{ target: name, days: category / day }] : []
  )
  const runs = rows.flatMap((row) => {
    const target = targets.find(({ name }) => name === row.target)
    if (!target) return []

    const category = typeof target.category === "number" ? "fixed" as const : target.category
    return [{ ...row, category }]
  })

  return { policy, revision: setting.revision, defaults: defaultRetention, fixed, runs }
})

/**
 * Writes the whole policy through the settings registry, which checks the revision, audits the change and publishes
 * `settings.updated`. A stale revision fails the settings `Conflict`.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const changeRetention = Effect.fn("Retention.change")(
  function*(change: { readonly revision: number; readonly policy: RetentionPolicy }) {
    const result = yield* write("system", "", "retention", {
      scope: "owner",
      revision: change.revision,
      value: change.policy
    })

    return { revision: result.revision }
  }
)
