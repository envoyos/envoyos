/**
 * Credentialed SSE streams for application and system views.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { liveGroup, type LiveHint, type LiveMessage, systemLive } from "@envoyos/api/Live"
import { CurrentTransaction, type Database } from "@envoyos/database/Database"
import { invitations } from "@envoyos/identity/access/Schema"
import { CurrentActor, RequestContext } from "@envoyos/identity/Contract"
import { Forbidden, Missing, Unauthorized, Unavailable } from "@envoyos/sdk/Errors"
import { desc } from "drizzle-orm"
import { Clock, Effect, Queue, Stream } from "effect"
import type { HttpServerRequest } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import { AccessRevocations } from "../identity/AccessRevocations.ts"
import { session } from "../identity/BrowserSession.ts"
import { DemoRecords } from "../identity/DemoRecords.ts"
import { currentGrant } from "../workspace/Providers.ts"
import { LiveUpdates } from "./LiveUpdates.ts"

type Message = typeof LiveMessage.Type
const refresh: Message = { refresh: true }
const revoked: Message = { revoked: true }

const audience = (apps: ReadonlyArray<string>, app: string, resource?: string, id?: string) =>
  session(apps, app, () => Effect.gen(function*() {
    const tx = yield* CurrentTransaction
    const actor = yield* CurrentActor
    const { now } = yield* RequestContext
    if (!actor) return yield* new Unauthorized()
    if (actor.kind === "owner") {
      if (resource === "demo") return yield* new Forbidden()
      return { kind: "owner", principal: actor.id } as const
    }
    if (resource && resource !== "demo") return yield* new Forbidden()

    const [grant] = yield* tx.select({ id: invitations.id }).from(invitations).where(
      currentGrant(app, actor.id, now)
    ).orderBy(desc(invitations.expires), invitations.id).limit(1)
    if (!grant) return yield* new Forbidden()

    const allowed = yield* (yield* DemoRecords).visible(grant.id)
    if (id && !allowed.has(id)) return yield* new Missing()
    return { kind: "guest", principal: grant.id, allowed } as const
  })).pipe(Effect.withSpan("Live.authorize"))

// The reader lost access: the session ended, the grant went away or the filtered item is no longer visible.
const isRefusal = (error: unknown): error is Unauthorized | Forbidden | Missing =>
  error instanceof Unauthorized || error instanceof Forbidden || error instanceof Missing

type Audience =
  | { readonly kind: "owner"; readonly principal: string }
  | { readonly kind: "guest"; readonly principal: string; readonly allowed: ReadonlySet<string> }

interface Batch {
  readonly refresh: boolean
  readonly hints: ReadonlyArray<typeof LiveHint.Type>
  readonly revalidate: boolean
}

/**
 * Turns batches into live messages after the connect-time `authorize`. An owner stream checks access again only when
 * a batch asks for it, which the caller signals on a session revocation or after a minute, so an idle stream costs one
 * session transaction a minute. A guest stream also checks on each batch, because its visible set filters the hints.
 * A refusal ends the stream with `revoked`.
 *
 * @internal
 */
export const follow = <E, R>(
  initial: Audience,
  authorize: Effect.Effect<Audience, E, R>,
  read: Effect.Effect<Batch>
) => {
  let visible = initial.kind === "guest" ? initial.allowed : new Set<string>()
  let checked: number | undefined

  const batches = Stream.fromEffectRepeat(Effect.gen(function*() {
    const batch = yield* read
    const now = yield* Clock.currentTimeMillis
    checked ??= now
    if (initial.kind === "owner" && !batch.revalidate && now - checked < 60000) {
      return batch.refresh ? [refresh] : batch.hints
    }

    const current = yield* authorize
    checked = now
    if (initial.kind !== current.kind || initial.principal !== current.principal) return [revoked]
    if (current.kind === "guest") {
      const changed = current.allowed.size !== visible.size || [...current.allowed].some((item) => !visible.has(item))
      visible = current.allowed
      return changed || batch.hints.some((hint) => current.allowed.has(hint.id)) ? [refresh] : []
    }
    return batch.refresh ? [refresh] : batch.hints
  })).pipe(
    Stream.flatMap((batch) => Stream.fromIterable<Message>(batch)),
    Stream.takeUntil((message) => "revoked" in message),
    Stream.catch((error) =>
      isRefusal(error) ?
        Stream.succeed(revoked) :
        Stream.fromEffect(Effect.logWarning("live authorization unavailable")).pipe(Stream.drain)
    )
  )

  return Stream.concat(Stream.succeed(refresh), batches)
}

/**
 * Authorizes a stream at connect. A refusal fails as itself. Any other failure, such as a database outage, answers
 * `503 Unavailable`, which the client retries, instead of a defect.
 *
 * @internal
 */
export const connect = <A, E, R>(authorize: Effect.Effect<A, E, R>) =>
  authorize.pipe(
    Effect.catch(Effect.fnUntraced(function*(error) {
      if (isRefusal(error)) return yield* Effect.fail<Unauthorized | Forbidden | Missing>(error)

      yield* Effect.logWarning("live authorization unavailable", error)
      return yield* new Unavailable()
    }))
  )

interface Query {
  readonly resource?: string | undefined
  readonly id?: string | undefined
}

const subscribe = (apps: ReadonlyArray<string>, app: string) =>
  Effect.fnUntraced(function*({ query }: { readonly query: Query }) {
    const context = yield* Effect.context<Database | HttpServerRequest.HttpServerRequest>()
    const authorize = audience(apps, app, query.resource, query.id).pipe(Effect.provide(context))
    const initial = yield* connect(authorize)
    const updates = yield* LiveUpdates
    const revocations = yield* AccessRevocations

    return Stream.unwrap(Effect.gen(function*() {
      const ended = yield* revocations.sessions
      const read = yield* updates.subscribe(
        (hint) =>
          hint.app === app && (initial.kind === "guest") === (hint.resource === "demo") &&
          (!query.resource || query.resource === hint.resource) && (!query.id || query.id === hint.id),
        Effect.raceFirst(Queue.take(ended), Effect.sleep("60 seconds"))
      )

      return follow(initial, authorize, read)
    }))
  })

/**
 * Refreshes on entry and overflow. Authorizes on connect, then again when any session ends, at least once a minute and
 * before each guest batch. Guests may subscribe to an application they hold a grant for.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const live = (apps: ReadonlyArray<string>, app: string) => {
  const group = liveGroup(app).prefix(`/${app}`)
  const layer = HttpApiBuilder.group(
    HttpApi.make("workspace").add(group),
    group.identifier,
    (handlers) => handlers.handle("subscribe", subscribe(apps, app))
  )

  return { group, layer }
}

/**
 * The owner's stream for system views, with the same refresh rules as {@link live}.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const systemLiveRoutes = (apps: ReadonlyArray<string>) => {
  const group = systemLive.prefix("/system")
  const layer = HttpApiBuilder.group(
    HttpApi.make("workspace").add(group),
    group.identifier,
    (handlers) => handlers.handle("subscribe", subscribe(apps, "system"))
  )

  return { group, layer }
}
