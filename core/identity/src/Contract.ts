/**
 * Principal and request context shared by authorization checks.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { CurrentTransaction, type Transaction } from "@envoyos/database/Database"
import type * as Identity from "@envoyos/protocol/Identity"
import type { Scope } from "@envoyos/sdk/Devices"
import { Context, Effect } from "effect"

import { events } from "./Schema.ts"

/**
 * An authenticated owner or guest with a separate indication of recent verification.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Actor = Identity.Actor

/**
 * The caller of the current request: a signed-in owner or guest, or `undefined` for an anonymous caller. Each entry
 * point provides it once, and an operation that checks or records the caller reads it with `yield*`.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class CurrentActor extends Context.Service<CurrentActor, Actor | undefined>()(
  "@envoyos/identity/Contract/CurrentActor"
) {}

/**
 * An active installed application as the request saw it, with the grants and access policy of its release.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type InstalledApp = {
  readonly id: string
  readonly slug: string
  readonly name?: string | null
  readonly lockedName?: string | null
  readonly revision?: number
  readonly restoring?: string | null
  readonly grants: ReadonlyArray<string>
  readonly release?: {
    readonly manifest: {
      readonly name?: string
      readonly access?: { readonly actions: ReadonlyArray<string>; readonly tester: boolean }
      readonly devices?: { readonly scopes: ReadonlyArray<typeof Scope.Type> }
    }
  }
}

/**
 * The context of the current request, fixed when the request starts. `now` is read from `Clock` once, so every check
 * and write of one request agrees on the time. `apps` lists the configured applications the request may address and
 * `installed`, when the entry point loaded them, the active installed applications.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class RequestContext extends Context.Service<RequestContext, {
  readonly now: number
  readonly origin: string
  readonly traceId: string
  readonly apps: ReadonlyArray<string>
  readonly installed?: ReadonlyArray<InstalledApp>
}>()("@envoyos/identity/Contract/RequestContext") {}

/**
 * The services an entry point provides to every operation of one request.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export type RequestServices = CurrentTransaction | CurrentActor | RequestContext

/**
 * Returns the function that provides every request service to an effect at once. One provision keeps the remaining
 * requirements a single `Exclude`, which a generic caller can still name.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export const provideRequest = (
  tx: Transaction,
  actor: Actor | undefined,
  request: RequestContext["Service"]
) => {
  const services = Context.make(CurrentTransaction, tx).pipe(
    Context.add(CurrentActor, actor),
    Context.add(RequestContext, request)
  )

  return <A, E, R>(self: Effect.Effect<A, E, R>): Effect.Effect<A, E, Exclude<R, RequestServices>> =>
    Effect.provideContext(self, services)
}

/**
 * Records the decision of the current actor with the request's trace ID in the current transaction.
 *
 * @stability unstable
 * @category logging
 * @since 0.0.1
 */
export const audit = Effect.fnUntraced(function*(action: string, target: string, decision = "allow") {
  const tx = yield* CurrentTransaction
  const actor = yield* CurrentActor
  const { now, traceId } = yield* RequestContext

  yield* tx.insert(events).values({
    actor: actor?.id ?? "anonymous",
    action,
    target,
    decision,
    at: now,
    trace: traceId
  })
})
