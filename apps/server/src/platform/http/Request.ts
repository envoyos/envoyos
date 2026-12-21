/**
 * Request services for HTTP handlers: the transaction, the caller and the request context of one request.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { SessionActor } from "@envoyos/api/Security"
import { Database, type Transaction } from "@envoyos/database/Database"
import { currentTraceId, submissionTrace } from "@envoyos/database/TraceContext"
import { type Actor, provideRequest } from "@envoyos/identity/Contract"
import { Forbidden } from "@envoyos/sdk/Errors"
import { sql } from "drizzle-orm"
import { Clock, Effect } from "effect"
import { HttpServerRequest } from "effect/http"

/**
 * The owner that `OwnerSession` admitted, narrowed so its ID is an `OwnerId`. `OwnerSession` never admits a guest, so
 * the `Forbidden` branch only guards a handler mounted behind the wrong middleware.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const currentOwner = Effect.flatMap(
  SessionActor,
  (actor) => actor.kind === "owner" ? Effect.succeed(actor) : Effect.fail(new Forbidden())
)

/**
 * Starts the request's work in `tx`: reads the clock and the trace ID once, tags a write transaction with the trace,
 * and returns the function that provides `tx`, the `RequestContext` and `actor` as `CurrentActor` to an effect. The
 * actor stays anonymous until the caller is known.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const context = Effect.fnUntraced(
  function*(tx: Transaction, request: HttpServerRequest.HttpServerRequest, apps: ReadonlyArray<string>) {
    const now = yield* Clock.currentTimeMillis
    const traceId = yield* currentTraceId

    if (request.method !== "GET") {
      const origin = yield* submissionTrace

      yield* tx.execute(sql`select set_config('workspace.trace',${traceId},true),
      set_config('workspace.originating_span',${origin ?? ""},true)`)
    }

    const current = { now, traceId, apps, origin: "https://" + request.headers.host }

    return <A, E, R>(self: Effect.Effect<A, E, R>, actor?: Actor) => provideRequest(tx, actor, current)(self)
  }
)

/**
 * Runs `work` in one transaction as the actor that `OwnerSession` or `MemberSession` provided. The session was read
 * in the middleware's own transaction, so a session revoked between the two reads still completes this one request.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const transact = Effect.fnUntraced(
  function*<A, E, R>(apps: ReadonlyArray<string>, work: Effect.Effect<A, E, R>) {
    const db = yield* Database
    const request = yield* HttpServerRequest.HttpServerRequest
    const { csrf: _csrf, ...actor } = yield* SessionActor

    return yield* db.transaction((tx) =>
      Effect.flatMap(context(tx, request, apps), (inRequest) => inRequest(work, actor))
    )
  }
)
