/**
 * Linked Beta's worker: each `note.updated` Linked Alpha publishes arrives as a `note.seen` job.
 * @stability unstable
 * @since 0.0.1
 */
import { run, type Work } from "@envoyos/runtime/Worker"
import { EventDelivery } from "@envoyos/sdk/Operations"
import { Effect, Schema } from "effect"
import type { SqlClient } from "effect/sql"

import { application, noteSeen } from "../app.ts"
import { receive } from "./Links.ts"

// A failing handler ends its run failed, which Core reports to the caller.
const handlers: Readonly<Record<string, Work<unknown, SqlClient.SqlClient>>> = {
  [noteSeen.name]: (assignment) =>
    Effect.gen(function*() {
      const delivery = yield* Schema.decodeUnknownEffect(EventDelivery)(assignment.input)

      yield* receive({
        event: delivery.event,
        note: delivery.resource.id,
        revision: delivery.resource.revision,
        title: delivery.fields["title"] ?? ""
      })

      return { event: delivery.event }
    })
}

/**
 * Claims and runs the jobs until interrupted.
 * @stability unstable
 * @category workers
 * @since 0.0.1
 */
export const worker = run(application, handlers)
