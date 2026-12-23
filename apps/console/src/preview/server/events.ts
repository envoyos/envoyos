/**
 * The `events` group: events, their subscribers and deliveries, and the automation rules. Reads answer from the
 * world through `eventsFixtures`, so the encode test checks what is served. Writes run the same actions the panel
 * dispatches. Endpoints are grouped by the domain that simulates them.
 * @stability unstable
 * @since 0.0.1
 */
import type { events } from "@envoyos/api/Events"
import { EnvoyosApi } from "@envoyos/client/Atoms"
import * as Store from "@envoyos/preview/Store"
import type * as Testing from "@envoyos/preview/Testing"
import { Invalid, Missing } from "@envoyos/sdk/Errors"
import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"

import { changeRule, configureSubscriber, replayEvent, ruleResult } from "../actions/execution.ts"
import { type Event, subscribersOf } from "../world/execution.ts"
import type { World } from "../world/World.ts"
import { cursorPage, knownCursor } from "./cursorPage.ts"
import { written } from "./written.ts"

const world = Store.read<World>()

const eventsPage = (items: ReadonlyArray<Event>, before?: string) => cursorPage(items, before, 100, (event) => event.id)

const attention = new Set(["failed", "quarantined", "unknown"])

/**
 * What each simulated read of `events` serves, built from the world.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const eventsFixtures = {
  events: {
    // Domain B: execution, activity, access and data
    rules: (world) => world.execution.automations,
    list: (world) => eventsPage(world.execution.events),
    catalogue: (world) => {
      const contracts = new Map<string, Event>()
      for (const event of world.execution.events) if (!contracts.has(event.name)) contracts.set(event.name, event)

      return [...contracts.values()].map((event) => ({
        name: event.name,
        version: event.version,
        resource: event.resource,
        description: "Published when a " + event.resource + " changes.",
        payload: { id: "The " + event.resource + " ID" },
        subscribers: [
          ...new Set(
            world.execution.deliveries.filter((delivery) => delivery.event === event.id).map((delivery) =>
              delivery.subscriber
            )
          )
        ]
      }))
    },
    failures: (world) => world.execution.deliveries.filter((delivery) => attention.has(delivery.state)),
    subscribers: (world) => subscribersOf(world.execution),
    audit: (world) => world.execution.decisions
  }
} satisfies Testing.Fixtures<typeof events, World>

const eventOf = Effect.fnUntraced(function*(id: string) {
  const event = (yield* world).execution.events.find((candidate) => candidate.id === id)
  if (!event) return yield* new Missing({})

  return event
})

const deliveriesOf = Effect.fnUntraced(function*(id: string) {
  const event = yield* eventOf(id)

  return (yield* world).execution.deliveries.filter((delivery) => delivery.event === event.id)
})

/**
 * The `events` handlers.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const eventsGroup = HttpApiBuilder.group(EnvoyosApi, "events", (handlers) =>
  handlers.handleAll({
    // Domain B: execution, activity, access and data
    rules: () => Effect.map(world, eventsFixtures.events.rules),
    // A preview changes nothing; any other change answers what it did, then applies.
    changeRule: Effect.fnUntraced(function*({ payload }) {
      const result = yield* Effect.fromResult(ruleResult(yield* world, payload))
      if (payload._tag !== "preview") yield* Store.act(changeRule, payload)

      return result
    }),
    list: Effect.fnUntraced(function*({ query }) {
      const items = (yield* world).execution.events.filter((event) =>
        (!query.app || event.app === query.app) && (!query.name || event.name === query.name)
      )
      // A cursor the server cannot read is `Invalid`. Preview cursors are event ids, so an unknown one is unreadable.
      if (!knownCursor(items, query.before, (event) => event.id)) return yield* new Invalid({})

      return eventsPage(items, query.before)
    }),
    catalogue: () => Effect.map(world, eventsFixtures.events.catalogue),
    failures: () => Effect.map(world, eventsFixtures.events.failures),
    subscribers: () => Effect.map(world, eventsFixtures.events.subscribers),
    configure: Effect.fnUntraced(function*({ params, payload }) {
      const next = yield* Store.act(configureSubscriber, params.subscriber, payload.mode, payload.capacity ?? null)

      return yield* written(next.execution.subscribers.find((subscriber) => subscriber.id === params.subscriber))
    }),
    audit: Effect.fnUntraced(function*({ query }) {
      const { decisions } = (yield* world).execution

      return query.event ? decisions.filter((decision) => decision.event === query.event) : decisions
    }),
    inspect: ({ params }) => eventOf(params.id),
    deliveries: ({ params }) => deliveriesOf(params.id),
    attempts: ({ params }) =>
      Effect.map(deliveriesOf(params.id), (deliveries) =>
        deliveries.map((delivery) => ({
          event: delivery.event,
          subscriber: delivery.subscriber,
          generation: delivery.generation,
          started: delivery.due,
          outcome: delivery.state,
          error: delivery.error
        }))),
    replay: Effect.fnUntraced(function*({ params, payload }) {
      const deliveries = yield* deliveriesOf(params.id)
      const names = deliveries.flatMap((delivery) =>
        payload.subscriber === undefined || delivery.subscriber === payload.subscriber ? [delivery.subscriber] : []
      )
      if (names.length === 0) return yield* new Missing({})
      if (!payload.preview) yield* Store.act(replayEvent, params.id, payload.reason, payload.subscriber ?? null)

      return names
    })
  }))
