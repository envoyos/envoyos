/**
 * Owner-authorized event inspection and audited changes.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { events } from "@envoyos/api/Events"
import { catalogue } from "@envoyos/events/Events"
import * as History from "@envoyos/events/History"
import { configure, recover } from "@envoyos/events/Replay"
import type { OwnerId } from "@envoyos/sdk/Identifiers"
import { Effect } from "effect"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import * as Failure from "../../platform/http/Failure.ts"
import { currentOwner } from "../../platform/http/Request.ts"
import * as WorkflowsFailure from "../workflows/Failure.ts"
import { change, overview } from "./Rules.ts"

/**
 * Mounts system-only event routes. The session was read before the handler, so history reads run outside it.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const eventRoutes = () => {
  const owner = <A, E, R>(work: (id: OwnerId) => Effect.Effect<A, E, R>) =>
    Effect.flatMap(currentOwner, (actor) => work(actor.id)).pipe(Failure.declare(WorkflowsFailure.job))

  const layer = HttpApiBuilder.group(HttpApi.make("workspace").add(events), "events", (h) =>
    h.handleAll({
      rules: () => owner(overview),
      changeRule: ({ payload }) => owner((id) => change(id, payload)),
      list: ({ query }) => owner(() => History.page(query)),
      inspect: ({ params }) => owner(() => History.inspect(params.id)),
      deliveries: ({ params }) => owner(() => History.deliveryHistory(params.id)),
      attempts: ({ params }) => owner(() => History.history(params.id)),
      failures: () => owner(() => History.deliveryHistory()),
      audit: ({ query }) => owner(() => History.decisions(query.event)),
      subscribers: () => owner(() => History.policies()),
      catalogue: () => Effect.succeed(catalogue),
      configure: ({ params, payload }) => owner((id) => configure(params.subscriber, id, payload)),
      replay: ({ params, payload }) => owner((id) => recover(params.id, id, payload))
    }))

  return { group: events, layer }
}
