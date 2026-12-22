/**
 * Fence work issued under an earlier schedule revision in the same transaction as an edit.
 * @stability unstable
 * @since 0.0.1
 */
import { inLiterals } from "@envoyos/database/Columns"
import type { Transaction } from "@envoyos/database/Database"
import { and, eq } from "drizzle-orm"
import { Effect } from "effect"

import { nonTerminal, runs } from "../Schema.ts"
import { transition } from "../Transitions.ts"
import { occurrences } from "./Schema.ts"

/**
 * Cancels the unfinished runs of a schedule's occurrences. A running run moves to `cancelling`.
 * @internal
 */
export const invalidate = Effect.fnUntraced(function*(tx: Transaction, id: string, actor: string) {
  const live = yield* tx.select({ run: runs }).from(occurrences).innerJoin(runs, eq(runs.id, occurrences.run))
    .where(
      and(
        eq(occurrences.schedule, id),
        inLiterals(runs.status, nonTerminal.filter((status) => status !== "cancelling" && status !== "reconciling"))
      )
    ).for(
      "update",
      {
        of: runs
      }
    )
  for (const { run } of live) {
    yield* transition(tx, run, actor, "schedule revised", {
      status: run.status === "running" ? "cancelling" : "cancelled"
    })
  }
})
