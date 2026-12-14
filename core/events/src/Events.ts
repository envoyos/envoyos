/**
 * Versioned lifecycle contracts and subscription validation.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { type Application, registeredProducts } from "@envoyos/protocol/Application"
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
 * The owning app is part of each product event name and cannot be supplied by the publisher.
 *
 * @stability experimental
 * @category operations
 * @since 0.0.1
 */
export const applicationEvents = (apps: ReadonlyArray<Pick<Application, "id" | "events">>) =>
  apps.flatMap(({ id, events }) => (events ?? []).map((event) => {
    if (!event.name.startsWith(id + ".")) throw new Error("Invalid event owner: " + event.name)
    return { ...event, app: id }
  }))

const products = applicationEvents(registeredProducts)
const owners = new Map(products.map((event) => [event.name + "@" + event.version, event.app]))

/** @internal */
export function allowsEvent(app: string, name: string, version: number) {
  const owner = owners.get(name + "@" + version)
  return !owner || owner === app
}

/**
 * Catalogue returned to developers. Rebuilds use a dedicated projection target.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const catalogue = [
  ...lifecycle.map((item) => ({ ...item, version: 1 })),
  ...products
].map(({ name, resource, search, version }) => ({
  name,
  resource,
  version,
  description: "Refresh " + resource + " from its authorized source after " + name,
  payload: { id: "Non-empty resource identifier" },
  subscribers: [
    "live",
    ...search ? ["search"] : [],
    .../^(identity|demo|notification)\./.test(name) ? [] : ["webhooks"],
    ...["workflow.run.failed", "workflow.approval.requested", "integration.failed", "integration.approval"].includes(
        name
      )
      ? ["inbox"]
      : []
  ]
}))

// Only the search projection can be rebuilt. Retry means the consumer deduplicates by event ID.
const consumers = new Map<string, { source: string; onInterruption: "retry" | "unknown"; rebuild: boolean }>(
  [
    ["live", { source: "live", onInterruption: "retry", rebuild: false }],
    ["search", { source: "search", onInterruption: "retry", rebuild: false }],
    ["search.rebuild", { source: "search", onInterruption: "retry", rebuild: true }],
    ["webhooks", { source: "webhooks", onInterruption: "retry", rebuild: false }],
    ["inbox", { source: "inbox", onInterruption: "retry", rebuild: false }]
  ] as const
)

/** @internal */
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
 * Rejects unknown versions, mismatched references and unexpected payload fields.
 *
 * @stability unstable
 * @category guards
 * @since 0.0.1
 */
export function supports(event: Envelope, subscriber: string) {
  const policy = deliveryPolicy(subscriber)
  if (!policy) return false
  const contract = definition(event.name, event.version)
  return contract?.resource === event.resource && allowsEvent(event.app, event.name, event.version) &&
    contract.subscribers.includes(policy.source) &&
    Schema.is(reference)(event.payload) && event.payload.id === event.resourceId &&
    Object.keys(event.payload).length === 1
}
