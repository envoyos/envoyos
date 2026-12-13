/**
 * Atomic publication for callers already inside an application transaction.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Transaction } from "@envoyos/database/Database"
import { sql } from "drizzle-orm"
import { Effect } from "effect"
import { allowsEvent, definition, type Envelope, EventError } from "./Events.ts"

/**
 * Appends a reference and its deliveries to the caller's transaction.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const publish = Effect.fn("Events.publish")(
  function*(
    tx: Transaction,
    change: {
      app: string
      name: string
      id: string
      version?: number
      revision?: number
      parent?: Envelope
      trace?: string
    }
  ) {
    const contract = definition(change.name, change.version ?? 1)

    if (
      !contract || !change.id || !change.app || !allowsEvent(change.app, change.name, contract.version) ||
      change.revision !== undefined && (!Number.isSafeInteger(change.revision) || change.revision < 0)
    ) return yield* new EventError({ reason: "Invalid" })

    const span = yield* Effect.currentSpan.pipe(Effect.option)
    const origin = span._tag === "Some" ? span.value.traceId + ":" + span.value.spanId : ""
    const trace = change.trace ?? (span._tag === "Some" ? span.value.traceId : null)

    // Conditional subscribers are resolved by a database trigger for every publication path.
    const direct = contract.subscribers.filter((id) => id !== "webhooks" && id !== "inbox")

    const { rows: [row] } = yield* tx.execute<{ id: string }>(sql`
      with submission as materialized (select set_config('workspace.originating_span',${origin}, true))
      select events.publish(
        ${change.app}, ${change.name}, ${contract.resource}, ${change.id},
        ${change.revision ?? null}::bigint, ${trace}, ${change.parent?.correlation ?? null}::uuid,
        ${change.parent?.id ?? null}::uuid, ${contract.version}, ${JSON.stringify(direct)}::jsonb
      ) as id from submission
    `)

    return row.id
  }
)
