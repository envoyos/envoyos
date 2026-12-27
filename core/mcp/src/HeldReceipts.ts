/**
 * Connected-account receipts that wait for the owner: how a client waits for the decision and gets the result.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { executions } from "@envoyos/integrations/Schema"
import { Missing } from "@envoyos/sdk/Errors"
import type { ReceiptId } from "@envoyos/sdk/Identifiers"
import { and, eq } from "drizzle-orm"
import { Effect } from "effect"

import { Current, recheck } from "./Access.ts"
import { patiently, type Progress } from "./OwnerWait.ts"

const read = Effect.fnUntraced(function*(id: ReceiptId) {
  const { principal } = yield* Current
  const db = yield* Database
  const [row] = yield* db.select().from(executions).where(
    and(eq(executions.id, id), eq(executions.owner, principal.owner))
  )

  return row ?? (yield* new Missing())
})

// No notification announces a decision, so this reads the one row every 2 seconds and the client every 30.
const decided = Effect.fnUntraced(function*(id: ReceiptId) {
  const client = yield* Current

  for (let reads = 1;; reads++) {
    const row = yield* read(id)
    if (row.state !== "pending") return row

    yield* Effect.sleep("2 seconds")
    if (reads % 15 === 0) yield* recheck(client, true)
  }
})

/**
 * Waits for the owner's decision on a receipt, as long as this request may wait, and returns the receipt as it then
 * stands.
 *
 * @internal
 */
export const decision = Effect.fnUntraced(function*(id: ReceiptId, progress: Progress) {
  yield* patiently(decided(id), progress)

  return yield* read(id)
})

/**
 * What the client sees of a connected-account call. A pending one links the approval in Console and says how to go on.
 *
 * @internal
 */
export const answer = (
  { receipt: { id, state, reason }, data, next }: {
    readonly receipt: typeof executions.$inferSelect
    readonly data: unknown
    readonly next: string | null
  },
  consoleOrigin: string
) => ({
  receipt: {
    id,
    state,
    reason,
    ...state === "pending" && {
      approve: consoleOrigin + "/executions",
      message:
        "The owner has not approved this call yet. To get its result, call workspace.resume with {\"receipt\":\"" +
        id + "\"}. Do not repeat this call."
    }
  },
  data,
  next
})
