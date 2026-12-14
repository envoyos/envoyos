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
import { Effect } from "effect"
import { HttpApi, HttpApiBuilder } from "effect/http-api"
import { owner } from "../system/Access.ts"
import { change, overview } from "./Rules.ts"

/**
 * Mounts system-only event routes. The session transaction closes before inspecting history.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const eventRoutes = (apps: ReadonlyArray<string>) => {
  const authorized = owner(apps)
  const layer = HttpApiBuilder.group(HttpApi.make("workspace").add(events), "events", (h) => h.handleAll({
    rules: () => authorized(overview),
    changeRule: ({ payload }) => authorized((actor) => change(actor, payload)),
    list: ({ query }) => authorized(() => History.list(query)),
    inspect: ({ params }) => authorized(() => History.inspect(params.id)),
    deliveries: ({ params }) => authorized(() => History.deliveryHistory(params.id)),
    attempts: ({ params }) => authorized(() => History.history(params.id)),
    failures: () => authorized(() => History.deliveryHistory()),
    audit: ({ query }) => authorized(() => History.decisions(query.event)),
    subscribers: () => authorized(() => History.policies()),
    catalogue: () => authorized(() => Effect.succeed(catalogue)),
    configure: ({ params, payload }) => authorized((actor) => configure(params.subscriber, actor, payload)),
    replay: ({ params, payload }) => authorized((actor) => recover(params.id, actor, payload))
  }))
  return { group: events, layer }
}
