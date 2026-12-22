/**
 * The `webhooks` group: webhook endpoints and deliveries. Reads answer from the world through `webhooksFixtures`, so
 * the encode test checks what is served. Writes run the connections actions, so they replay after a reload.
 * @stability unstable
 * @since 0.0.1
 */
import type { webhooks } from "@envoyos/api/Webhooks"
import { EnvoyosApi } from "@envoyos/client/Atoms"
import * as Store from "@envoyos/preview/Store"
import type * as Testing from "@envoyos/preview/Testing"
import { Missing } from "@envoyos/sdk/Errors"
import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"

import { configureWebhook, createWebhook, redeliver, rotateWebhook } from "../actions/webhooks.ts"
import type { World } from "../world/World.ts"
import { written } from "./written.ts"

const world = Store.read<World>()

const versionOf = (current: World, id: string) =>
  Effect.fromNullishOr(current.connections.webhooks.find((item) => item.id === id)).pipe(
    Effect.mapError(() => new Missing({})),
    Effect.map(({ version }) => ({ id, version }))
  )

/**
 * What each simulated read of `webhooks` serves, built from the world.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const webhooksFixtures = {
  webhooks: {
    // Domain C: observability, intelligence and connections
    list: (world) => world.connections.webhooks
  }
} satisfies Testing.Fixtures<typeof webhooks, World>

/**
 * The `webhooks` handlers.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const webhooksGroup = HttpApiBuilder.group(EnvoyosApi, "webhooks", (handlers) =>
  handlers.handleAll({
    // Domain C: observability, intelligence and connections
    list: () => Effect.map(world, webhooksFixtures.webhooks.list),
    create: Effect.fnUntraced(function*({ payload }) {
      const next = yield* Store.act(
        createWebhook,
        payload.label,
        payload.events,
        payload.direction === "incoming"
          ? { connection: payload.connection }
          : { app: payload.app, destination: payload.destination }
      )
      const { id, version } = next.connections.webhooks[0]

      return { id, version }
    }),
    configure: Effect.fnUntraced(function*({ params, payload }) {
      const next = yield* Store.act(configureWebhook, params.id, payload.enabled, payload.version)
      return yield* versionOf(next, params.id)
    }),
    rotate: Effect.fnUntraced(function*({ params }) {
      const next = yield* Store.act(rotateWebhook, params.id)
      return yield* versionOf(next, params.id)
    }),
    history: Effect.fnUntraced(function*({ params }) {
      const history = (yield* world).connections.histories.find((item) => item.webhook === params.id)
      if (!history) return yield* new Missing({})

      const { webhook: _webhook, ...served } = history

      return served
    }),
    replay: Effect.fnUntraced(function*({ params, payload }) {
      const next = yield* Store.act(redeliver, params.id, payload.action)
      const delivery = yield* written(
        next.connections.histories.flatMap((item) => item.outgoing).find((item) => item.id === params.id)
      )

      return { id: delivery.id, state: delivery.state }
    })
  }))
