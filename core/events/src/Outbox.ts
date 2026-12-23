/**
 * Atomic publication for callers already inside an application transaction.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Transaction } from "@envoyos/database/Database"
import { submissionTrace } from "@envoyos/database/TraceContext"
import { sql } from "drizzle-orm"
import { Effect } from "effect"

import { definition, type Envelope, EventError } from "./Events.ts"

/**
 * Appends a reference and its deliveries to the caller's transaction. The database routes it to its subscribers from
 * `events.routes`, the same way as an event a trigger publishes, unless `subscribers` names them. A lifecycle event
 * takes its resource from Core's catalogue. An installed app's event passes `resource` from the manifest that
 * declares it instead. `revision` passes through unchanged, and Core counts one when it is left out.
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
      resource?: string
      subscribers?: ReadonlyArray<string>
    }
  ) {
    const version = change.version ?? 1
    const resource = change.resource ?? definition(change.name, version)?.resource

    if (
      !resource || !change.id || !change.app ||
      change.revision !== undefined && (!Number.isSafeInteger(change.revision) || change.revision < 0)
    ) return yield* new EventError({ reason: "Invalid" })

    const span = yield* Effect.currentSpan.pipe(Effect.option)
    const origin = (yield* submissionTrace) ?? ""
    const trace = change.trace ?? (span._tag === "Some" ? span.value.traceId : null)
    const subscribers = change.subscribers ? JSON.stringify(change.subscribers) : null

    const { rows: [row] } = yield* tx.execute<{ id: string }>(sql`
      with submission as materialized (select set_config('workspace.originating_span',${origin}, true))
      select events.publish(
        ${change.app}, ${change.name}, ${resource}, ${change.id},
        ${change.revision ?? null}::bigint, ${trace}, ${change.parent?.correlation ?? null}::uuid,
        ${change.parent?.id ?? null}::uuid, ${version}, ${subscribers}::jsonb
      ) as id from submission
    `)

    return row.id
  }
)
