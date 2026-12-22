/**
 * The webhooks of the connections slice: endpoints and their delivery history, built from the cast's GitHub account.
 * `connections()` puts them in `ConnectionsSlice`.
 * @stability unstable
 * @since 0.0.1
 */
import type { Cast } from "../cast.ts"
import { previewId } from "../ids.ts"
import type { Served } from "../served.ts"
import { localId } from "./localIds.ts"

/**
 * A webhook endpoint as the list serves it.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Webhook = Served<"webhooks", "list">[number]

/**
 * One webhook's delivery history.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type WebhookHistory = Served<"webhooks", "history"> & { readonly webhook: string }

const minute = 60_000
const hour = 60 * minute

/**
 * Build the webhooks of the connections slice: an incoming GitHub hook and an outgoing release hook whose last
 * delivery failed, and 20 in heavy. Nothing without a GitHub account.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const webhooks = (cast: Cast, now: number): {
  readonly webhooks: ReadonlyArray<Webhook>
  readonly histories: ReadonlyArray<WebhookHistory>
} => {
  const github = cast.connections.accounts.find((account) => account.provider === "github")
  if (!github) return { webhooks: [], histories: [] }

  const count = cast.scenario === "heavy" ? 20 : 2
  const webhooks: Array<Webhook> = []
  const histories: Array<WebhookHistory> = []

  for (let index = 0; index < count; index++) {
    const id = previewId("webhook", index + 1)
    const incoming = index % 2 === 0
    // The household's outgoing release hook is failing: its last delivery was refused.
    const failing = index === 1

    webhooks.push({
      id,
      label: index === 0 ? "Repository events" : index === 1 ? "Release events" : "Hook " + (index + 1),
      provider: incoming ? "github" : null,
      connection: incoming ? github.id : null,
      destination: incoming ? null : "https://hooks.example.com/releases/" + (index + 1),
      app: incoming ? null : "drive",
      events: incoming ? ["issue.updated"] : ["release.published"],
      enabled: true,
      version: index === 0 ? 2 : 1,
      rejected: index === 0 ? 1 : 0,
      lastFailure: index === 0 ? "Invalid signature" : failing ? "Destination answered 502" : null,
      lastRejected: index === 0 ? now - 25 * minute : null
    })
    histories.push({
      webhook: id,
      incoming: incoming
        ? Array.from({ length: 3 }, (_, at) => ({
          id: localId("incoming", index * 10 + at),
          kind: "issue.updated",
          received: now - (at + 1) * 9 * minute
        }))
        : [],
      outgoing: incoming ? [] : [
        {
          id: previewId("webhookDelivery", index * 10 + 1),
          event: localId("event", index * 10 + 1),
          state: failing ? "failed" : "delivered",
          generation: failing ? 3 : 1,
          due: now - 5 * minute,
          created: now - 5 * minute
        },
        {
          id: previewId("webhookDelivery", index * 10 + 2),
          event: localId("event", index * 10 + 2),
          state: "delivered",
          generation: 1,
          due: now - 2 * hour,
          created: now - 2 * hour
        }
      ],
      attempts: incoming ? [] : [{
        delivery: previewId("webhookDelivery", index * 10 + 1),
        generation: failing ? 3 : 1,
        version: 1,
        started: now - 5 * minute,
        elapsed: 840,
        status: failing ? 502 : 200,
        outcome: failing ? "failed" : "delivered",
        reason: failing ? "Bad gateway" : null
      }]
    })
  }

  return { webhooks, histories }
}
