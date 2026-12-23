/**
 * The connections domain's webhook actions: endpoints, key rotation and deliveries. Named `connections.<verb>` like
 * the rest of the domain. A delivery announces a `webhook` live event, so an open webhook page refreshes.
 * @stability unstable
 * @since 0.0.1
 */
import * as Store from "@envoyos/preview/Store"
import { Conflict, Missing } from "@envoyos/sdk/Errors"
import { Result } from "effect"

import { previewId } from "../ids.ts"
import { localId } from "../world/localIds.ts"
import type { WebhookHistory } from "../world/webhooks.ts"
import type { World } from "../world/World.ts"
import { next, type Outcome, replace, update } from "./connectionsChange.ts"

// --- Webhooks -----------------------------------------------------------------------------------------------------

const setHistory = (world: World, webhook: string, change: (history: WebhookHistory) => WebhookHistory) =>
  update(world, ({ histories }) => ({
    histories: histories.map((history) => history.webhook === webhook ? change(history) : history)
  }))

/**
 * Register a webhook endpoint: `incoming` from an account's provider, or `outgoing` from an app to a destination.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const createWebhook = Store.defineAction(
  "connections.createWebhook",
  (
    world: World,
    label: string,
    events: ReadonlyArray<string>,
    target: { readonly connection: string } | { readonly app: string; readonly destination: string }
  ) => {
    const account = "connection" in target
      ? world.connections.accounts.find((item) => item.id === target.connection)
      : undefined
    if ("connection" in target && !account) return Result.fail(new Missing({}))

    const id = previewId("webhook", next(world))

    return Store.change(
      update(world, ({ webhooks, histories, sequence }) => ({
        webhooks: [{
          id,
          label,
          provider: account?.provider ?? null,
          connection: account?.id ?? null,
          destination: "destination" in target ? target.destination : null,
          app: "app" in target ? target.app : null,
          events: [...events],
          enabled: true,
          version: 1,
          rejected: 0,
          lastFailure: null,
          lastRejected: null
        }, ...webhooks],
        histories: [{ webhook: id, incoming: [], outgoing: [], attempts: [] }, ...histories],
        sequence: sequence + 1
      })),
      { resource: "webhook", id, name: "webhook.created" }
    )
  }
)

/**
 * Enable or disable an endpoint. A `version` the owner did not review fails `Conflict`.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const configureWebhook = Store.defineAction(
  "connections.configureWebhook",
  (world: World, id: string, enabled: boolean, version: number): Outcome<Missing | Conflict> => {
    const webhook = world.connections.webhooks.find((item) => item.id === id)
    if (!webhook) return Result.fail(new Missing({}))
    if (webhook.version !== version) return Result.fail(new Conflict({}))

    return Store.change(
      update(world, ({ webhooks }) => ({
        webhooks: replace(webhooks, id, (item) => ({ ...item, enabled, version: item.version + 1 }))
      })),
      { resource: "webhook", id, name: enabled ? "webhook.enabled" : "webhook.disabled" }
    )
  }
)

/**
 * Rotate an endpoint's signing key. The key itself never enters the world; the version records the change.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const rotateWebhook = Store.defineAction(
  "connections.rotateWebhook",
  (world: World, id: string) =>
    world.connections.webhooks.some((item) => item.id === id)
      ? Store.change(
        update(world, ({ webhooks }) => ({
          webhooks: replace(webhooks, id, (item) => ({
            ...item,
            version: item.version + 1,
            rejected: 0,
            lastFailure: null
          }))
        })),
        { resource: "webhook", id, name: "webhook.rotated" }
      )
      : Result.fail(new Missing({}))
)

/**
 * Retry a failed outgoing delivery, or settle an unknown one as `confirmed` or `absent`, as production does: a
 * confirmed delivery is `accepted`, and a retry or an absent one is `pending` again for the worker. A disabled webhook
 * refuses all but `confirmed`, and a delivery in any other state fails `Conflict`.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const redeliver = Store.defineAction(
  "connections.redeliver",
  (world: World, delivery: string, action: "retry" | "confirmed" | "absent"): Outcome<Missing | Conflict> => {
    const history = world.connections.histories.find((item) => item.outgoing.some(({ id }) => id === delivery))
    const current = history?.outgoing.find(({ id }) => id === delivery)
    const webhook = world.connections.webhooks.find((item) => item.id === history?.webhook)

    if (!history || !current || !webhook) return Result.fail(new Missing({}))
    if (current.state !== (action === "retry" ? "failed" : "unknown") || (!webhook.enabled && action !== "confirmed")) {
      return Result.fail(new Conflict({}))
    }

    const state = action === "confirmed" ? "accepted" : "pending"

    return Store.change(
      setHistory(world, history.webhook, (item) => ({
        ...item,
        outgoing: item.outgoing.map((row) => row.id === delivery ? { ...row, state, due: world.now } : row)
      })),
      { resource: "webhook", id: history.webhook, name: "webhook.delivery." + state }
    )
  }
)

/**
 * A delivery arrives or leaves now: incoming endpoints receive an event, outgoing ones deliver one. With `fails` an
 * outgoing delivery is refused by its destination and an incoming one is rejected for its signature.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const deliverWebhook = Store.defineAction("connections.deliver", (world: World, id: string, fails: boolean) => {
  const webhook = world.connections.webhooks.find((item) => item.id === id)
  if (!webhook) return Result.fail(new Missing({}))

  const index = next(world)
  const delivery = previewId("webhookDelivery", index)
  const incoming = webhook.connection !== null
  const withHistory = setHistory(world, id, (history) =>
    incoming
      ? fails
        ? history
        : {
          ...history,
          incoming: [
            { id: localId("incoming", index), kind: webhook.events[0] ?? "event", received: world.now },
            ...history.incoming
          ]
        }
      : {
        ...history,
        outgoing: [{
          id: delivery,
          event: localId("event", index),
          state: fails ? "failed" : "delivered",
          generation: 1,
          due: world.now,
          created: world.now
        }, ...history.outgoing],
        attempts: [{
          delivery,
          generation: 1,
          version: webhook.version,
          started: world.now,
          elapsed: fails ? 10_000 : 220,
          status: fails ? 502 : 200,
          outcome: fails ? "failed" : "delivered",
          reason: fails ? "Bad gateway" : null
        }, ...history.attempts]
      })

  return Store.change(
    update(withHistory, ({ webhooks, sequence }) => ({
      webhooks: replace(webhooks, id, (item) =>
        fails
          ? {
            ...item,
            rejected: incoming ? item.rejected + 1 : item.rejected,
            lastFailure: incoming ? "Invalid signature" : "Destination answered 502",
            lastRejected: incoming ? world.now : item.lastRejected
          }
          : item),
      sequence: sequence + 1
    })),
    { resource: "webhook", id, name: fails ? "webhook.delivery.failed" : "webhook.delivery.delivered" }
  )
})

/**
 * Every webhook action.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const webhookActions: ReadonlyArray<Store.AnyAction<World>> = [
  createWebhook,
  configureWebhook,
  rotateWebhook,
  redeliver,
  deliverWebhook
]
