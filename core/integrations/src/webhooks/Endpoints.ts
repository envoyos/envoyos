/**
 * Fresh owner approval for endpoint selection, key rotation, disablement and replay.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { CurrentTransaction } from "@envoyos/database/Database"
import { catalogue } from "@envoyos/events/Events"
import { audit, CurrentActor, RequestContext } from "@envoyos/identity/Contract"
import { Credentials } from "@envoyos/identity/Credentials"
import { vault } from "@envoyos/identity/Schema"
import { type ReplayAction, SigningKey, WebhookRegistration } from "@envoyos/protocol/Webhooks"
import { Forbidden, FreshSignInRequired, Missing } from "@envoyos/sdk/Errors"
import { and, desc, eq } from "drizzle-orm"
import { Effect, Redacted, Schema } from "effect"
import { randomUUID } from "node:crypto"

import { authorized } from "../Policy.ts"
import { connections } from "../Schema.ts"
import { attempts, deliveries, endpoints, receipts } from "./Schema.ts"
import { destination } from "./Transport.ts"

/**
 * Invalid event selection, destination or state change.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class WebhookError extends Schema.TaggedError<WebhookError>()("WebhookError", {
  reason: Schema.Literals(["Invalid", "Conflict", "Missing"])
}) {}

/**
 * Registers an encrypted key for one active connection or one approved target.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const create = Effect.fn("Webhooks.create")(function*(request: typeof WebhookRegistration.Type) {
  const { apps, now } = yield* RequestContext

  const actor = yield* CurrentActor
  const tx = yield* CurrentTransaction

  if (actor?.kind !== "owner") return yield* new Forbidden()
  if (!actor.fresh) return yield* new FreshSignInRequired()
  if (!Schema.is(WebhookRegistration)(request) || new Set(request.events).size !== request.events.length) {
    return yield* new WebhookError({ reason: "Invalid" })
  }

  const id = randomUUID()

  const route = yield* Effect.gen(function*() {
    if (request.direction === "incoming") {
      const [account] = yield* tx.select({
        connection: connections.id,
        provider: connections.provider,
        connectionRevision: connections.revision
      }).from(connections)
        .where(
          and(eq(connections.id, request.connection), eq(connections.owner, actor.id), eq(connections.state, "active"))
        ).for("share")

      if (!account) return yield* new Missing()

      return account
    }

    if (request.app !== "system" && !(yield* authorized(tx, request.app, apps))) return yield* new Forbidden()

    if (
      !(yield* destination(request.destination)) ||
      !request.events.every((name) =>
        catalogue.some((entry) => entry.name === name && entry.subscribers.includes("webhooks"))
      )
    ) return yield* new WebhookError({ reason: "Invalid" })

    return { app: request.app, destination: request.destination }
  })

  const credential = yield* (yield* Credentials).store("webhooks", id, request.key)

  yield* tx.insert(endpoints).values({
    ...route,
    id,
    owner: actor.id,
    label: request.label,
    events: [...request.events],
    credential,
    since: now
  })

  yield* audit("webhook.create", id)

  return { id, version: 1 }
})

/**
 * Atomically switches signing keys or changes admission. Existing in-flight requests may finish. An admission change
 * names the endpoint version the owner reviewed and fails with `Conflict` once the key was rotated since.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const change = Effect.fn("Webhooks.change")(
  function*(id: string, request: { key: Redacted.Redacted<string> } | { enabled: boolean; version: number }) {
    const { now } = yield* RequestContext

    const actor = yield* CurrentActor
    const tx = yield* CurrentTransaction

    if (actor?.kind !== "owner") return yield* new Forbidden()
    if (!actor.fresh) return yield* new FreshSignInRequired()

    const [endpoint] = yield* tx.select().from(endpoints).where(
      and(eq(endpoints.id, id), eq(endpoints.owner, actor.id))
    ).for("update")

    if (!endpoint) return yield* new WebhookError({ reason: "Missing" })

    if ("key" in request) {
      if (!Schema.is(SigningKey)(Redacted.value(request.key))) return yield* new WebhookError({ reason: "Invalid" })

      const credential = yield* (yield* Credentials).store("webhooks", id, request.key)

      yield* tx.update(vault).set({ suspended: true }).where(eq(vault.id, endpoint.credential))
      yield* tx.update(endpoints).set({ version: endpoint.version + 1, credential }).where(eq(endpoints.id, id))

      yield* audit("webhook.rotate", id)

      return { id, version: endpoint.version + 1 }
    }

    if (request.version !== endpoint.version) return yield* new WebhookError({ reason: "Conflict" })

    if (request.enabled !== endpoint.enabled) {
      yield* tx.update(endpoints).set({ enabled: request.enabled, since: now }).where(eq(endpoints.id, id))

      yield* audit(request.enabled ? "webhook.enable" : "webhook.disable", id)
    }

    return { id, version: endpoint.version }
  }
)

/**
 * Lists webhook definitions without key references or credential-bearing request data.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const list = Effect.fn("Webhooks.list")(function*() {
  const tx = yield* CurrentTransaction
  const actor = yield* CurrentActor

  if (actor?.kind !== "owner") return yield* new Forbidden()

  return yield* tx.select({
    id: endpoints.id,
    label: endpoints.label,
    provider: endpoints.provider,
    connection: endpoints.connection,
    destination: endpoints.destination,
    app: endpoints.app,
    events: endpoints.events,
    enabled: endpoints.enabled,
    version: endpoints.version,
    rejected: endpoints.rejected,
    lastFailure: endpoints.lastFailure,
    lastRejected: endpoints.lastRejected
  }).from(endpoints).where(eq(endpoints.owner, actor.id)).orderBy(endpoints.id)
})

/**
 * Returns the latest accepted receipts, outbound delivery states and sanitized attempts.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const history = Effect.fn("Webhooks.history")(function*(id: string) {
  const actor = yield* CurrentActor

  if (actor?.kind !== "owner") return yield* new Forbidden()

  const tx = yield* CurrentTransaction

  const [endpoint] = yield* tx.select({ id: endpoints.id }).from(endpoints).where(
    and(eq(endpoints.id, id), eq(endpoints.owner, actor.id))
  )

  if (!endpoint) return yield* new WebhookError({ reason: "Missing" })

  const incoming = yield* tx.select({ id: receipts.id, kind: receipts.kind, received: receipts.received }).from(
    receipts
  )
    .where(eq(receipts.endpoint, id)).orderBy(desc(receipts.received), receipts.id).limit(100)

  const outgoing = yield* tx.select({
    id: deliveries.id,
    event: deliveries.event,
    state: deliveries.state,
    generation: deliveries.generation,
    due: deliveries.due,
    created: deliveries.created
  })
    .from(deliveries).where(eq(deliveries.endpoint, id)).orderBy(desc(deliveries.created), deliveries.id).limit(100)

  const recent = yield* tx.select({ attempt: attempts }).from(attempts).innerJoin(
    deliveries,
    eq(deliveries.id, attempts.delivery)
  )
    .where(eq(deliveries.endpoint, id)).orderBy(desc(attempts.started), attempts.delivery, desc(attempts.generation))
    .limit(100)

  return { incoming, outgoing, attempts: recent.map((row) => row.attempt) }
})

/**
 * Recovers explicit failures only. An uncertain write requires evidence from the destination.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const replay = Effect.fn("Webhooks.replay")(function*(id: string, action: typeof ReplayAction.Type) {
  const tx = yield* CurrentTransaction
  const actor = yield* CurrentActor
  const { apps, now } = yield* RequestContext

  if (actor?.kind !== "owner") return yield* new Forbidden()
  if (!actor.fresh) return yield* new FreshSignInRequired()

  const [row] = yield* tx.select({
    state: deliveries.state,
    enabled: endpoints.enabled,
    app: endpoints.app,
    destination: endpoints.destination
  }).from(deliveries)
    .innerJoin(endpoints, eq(endpoints.id, deliveries.endpoint)).where(
      and(eq(deliveries.id, id), eq(endpoints.owner, actor.id))
    ).for("update")

  if (!row) return yield* new WebhookError({ reason: "Missing" })

  if (
    (action === "retry" ? row.state !== "failed" : row.state !== "unknown") || (!row.enabled && action !== "confirmed")
  ) return yield* new WebhookError({ reason: "Conflict" })

  if (
    action !== "confirmed" && (!row.app || !row.destination || !(yield* destination(row.destination)) ||
      (row.app !== "system" && !(yield* authorized(tx, row.app, apps))))
  ) return yield* new Forbidden()

  const state = action === "confirmed" ? "accepted" : "pending"

  yield* tx.update(deliveries).set({ state, due: now, failures: 0 }).where(eq(deliveries.id, id))

  yield* audit("webhook." + action, id)

  return { id, state }
})
