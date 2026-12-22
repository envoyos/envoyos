/**
 * Versioned lifecycle contracts and subscription validation.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Uuid } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"

import { lifecycle } from "./Lifecycle.ts"
import type { outbox } from "./Schema.ts"

/**
 * A committed event, including its original trace and causal chain.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Envelope = typeof outbox.$inferSelect

/**
 * Public operation failure without stored details or provider data.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class EventError extends Schema.TaggedError<EventError>()("EventError", {
  reason: Schema.Literals(["Invalid", "Missing", "Conflict"])
}) {}

const reference = Schema.Struct({ id: Schema.NonEmptyString })

/**
 * Rejects conflicting contracts and consumers without a decoder before dispatch.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export function register(
  contracts: ReadonlyArray<{ name: string; version: number; resource: string; subscribers: ReadonlyArray<string> }>,
  consumers: ReadonlyArray<string>
) {
  const registry = new Map<string, typeof contracts[number]>()
  const known = new Set(consumers)
  if (known.size !== consumers.length) throw new Error("Duplicate event subscriber")
  for (const contract of contracts) {
    const key = contract.name + "@" + contract.version
    if (
      registry.has(key) || !Number.isSafeInteger(contract.version) || contract.version < 1 ||
      !contract.subscribers.length ||
      new Set(contract.subscribers).size !== contract.subscribers.length ||
      contract.subscribers.some((id) => !known.has(id))
    ) throw new Error("Invalid event registration " + key)
    registry.set(key, contract)
  }
  return registry
}

/**
 * Catalogue returned to developers. Rebuilds use a dedicated projection target.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const catalogue = lifecycle.map(({ name, resource, search, webhooks, inbox }) => ({
  name,
  resource,
  version: 1,
  description: "Refresh " + resource + " from its authorized source after " + name,
  payload: { id: "Non-empty resource identifier" },
  subscribers: [
    "live",
    ...search ? ["search"] : [],
    ...webhooks ? ["webhooks"] : [],
    ...inbox ? ["inbox"] : []
  ]
}))

// Only the search projection can be rebuilt. Every consumer deduplicates by event ID, so interrupted work retries.
// `apps` delivers installed-app events to the apps the owner subscribed. No lifecycle contract lists it.
const consumers: ReadonlyMap<string, { readonly source: string; readonly rebuild: boolean }> = new Map(
  [
    ["live", { source: "live", rebuild: false }],
    ["search", { source: "search", rebuild: false }],
    ["search.rebuild", { source: "search", rebuild: true }],
    ["webhooks", { source: "webhooks", rebuild: false }],
    ["inbox", { source: "inbox", rebuild: false }],
    ["apps", { source: "apps", rebuild: false }]
  ] as const
)

/**
 * The source and rebuild policy of a platform subscriber, or `undefined` for an unknown one.
 * @internal
 */
export const deliveryPolicy = (id: string) => consumers.get(id)

const contracts = register(catalogue, Array.from(consumers.keys()))

/**
 * Resolves the requested wire contract without upgrading a retained event.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const definition = (name: string, version: number) => contracts.get(name + "@" + version)

/**
 * Rejects unknown versions, mismatched references and unexpected payload fields. An installed app's event has no
 * lifecycle contract: its manifest declares it, and Core checked it against that declaration when the app published
 * it. Only `apps` admits one, and `apps` admits nothing else, so a platform event never reaches another app.
 *
 * @stability unstable
 * @category guards
 * @since 0.0.1
 */
export function supports(event: Envelope, subscriber: string) {
  const policy = deliveryPolicy(subscriber)
  if (!policy) return false
  const contract = definition(event.name, event.version)
  const known = policy.source === "apps"
    ? !contract && Schema.is(Uuid)(event.app)
    : contract?.resource === event.resource && contract.subscribers.includes(policy.source)
  return known && Schema.is(reference)(event.payload) && event.payload.id === event.resourceId &&
    Object.keys(event.payload).length === 1
}
