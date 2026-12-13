/**
 * Credentialed SSE streams for application and system views.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { liveGroup, type LiveMessage } from "@envoyos/api/Live"
import type { Database } from "@envoyos/database/Database"
import { demoItems, invitations } from "@envoyos/identity/access/Schema"
import { denied, Unauthorized } from "@envoyos/identity/Contract"
import { desc, eq } from "drizzle-orm"
import { Effect, Stream } from "effect"
import type { HttpServerRequest } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import { session } from "../identity/BrowserSession.ts"
import { currentGrant } from "../workspace/Providers.ts"
import { LiveUpdates } from "./LiveUpdates.ts"

type Message = typeof LiveMessage.Type
const refresh: Message = { refresh: true }
const revoked: Message = { revoked: true }

const audience = (apps: ReadonlyArray<string>, app: string, resource?: string, id?: string) =>
  session(apps, app, (call) => Effect.gen(function*() {
    if (!call.actor) return yield* denied
    if (call.actor.kind === "owner") {
      if (resource === "demo") return yield* denied
      return { kind: "owner", principal: call.actor.id } as const
    }
    if (resource && resource !== "demo") return yield* denied

    const [grant] = yield* call.tx.select({ id: invitations.id }).from(invitations).where(
      currentGrant(app, call.actor.id, call.now)
    ).orderBy(desc(invitations.expires), invitations.id).limit(1)
    if (!grant) return yield* denied

    const items = yield* call.tx.select({ id: demoItems.id }).from(demoItems).where(eq(demoItems.grant, grant.id))
    const allowed = new Set(items.map((item) => item.id))
    if (id && !allowed.has(id)) return yield* denied
    return { kind: "guest", principal: grant.id, allowed } as const
  })).pipe(Effect.withSpan("Live.authorize"))

/**
 * Refreshes on entry and overflow. Checks authority again before emitting each batch.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const live = (apps: ReadonlyArray<string>, app: string) => {
  const id = "live:" + app
  const group = liveGroup(id).prefix(`/${app}`)
  const layer = HttpApiBuilder.group(HttpApi.make("workspace").add(group), id, (handlers) =>
    handlers.handleAll({
      subscribe: Effect.fnUntraced(function*({ query }) {
        const context = yield* Effect.context<Database | HttpServerRequest.HttpServerRequest>()
        const authorize = audience(apps, app, query.resource, query.id).pipe(Effect.provide(context))
        const initial = yield* authorize.pipe(
          Effect.mapError((error) =>
            error instanceof Unauthorized ? { _tag: "Unauthorized" } as const : { _tag: "Unavailable" } as const
          )
        )
        const updates = yield* LiveUpdates

        return Stream.unwrap(Effect.gen(function*() {
          const read = yield* updates.subscribe((hint) =>
            hint.app === app && (initial.kind === "guest") === (hint.resource === "demo") &&
            (!query.resource || query.resource === hint.resource) && (!query.id || query.id === hint.id)
          )
          let visible = initial.kind === "guest" ? initial.allowed : new Set<string>()
          const batches = Stream.fromEffectRepeat(Effect.gen(function*() {
            const batch = yield* read
            const current = yield* authorize
            if (initial.kind !== current.kind || initial.principal !== current.principal) return [revoked]
            if (current.kind === "guest") {
              const changed = current.allowed.size !== visible.size ||
                [...current.allowed].some((item) => !visible.has(item))
              visible = current.allowed
              return changed || batch.hints.some((hint) => current.allowed.has(hint.id)) ? [refresh] : []
            }
            return batch.refresh ? [refresh] : batch.hints
          })).pipe(
            Stream.flatMap((batch) => Stream.fromIterable<Message>(batch)),
            Stream.takeUntil((message) => "revoked" in message),
            Stream.catch((error) =>
              error instanceof Unauthorized ?
                Stream.succeed(revoked) :
                Stream.fromEffect(Effect.logWarning("live authorization unavailable")).pipe(Stream.drain)
            )
          )

          return Stream.concat(Stream.succeed(refresh), batches)
        }))
      })
    }))
  return { group, layer }
}
