/**
 * Calls to the operations another installed app provides, through Core. Core checks the owner's link, the provider's
 * contract and the kill switch on every call, and again before it hands back the output.
 * @stability unstable
 * @since 0.0.1
 */
import { AccessDenied } from "@envoyos/sdk/Access"
import { Failure, ServiceError, ServiceReason } from "@envoyos/sdk/Intelligence"
import { AppCall, AppCallReply, callTarget } from "@envoyos/sdk/Operations"
import { Context, Effect, Layer, Schema } from "effect"

import { InstalledSession, type IssuerUnavailable, type Refusal } from "./Installed.ts"

// A reason outside the subset Core documents for `apps.call` breaks the contract, so it reads as an outage.
const reasons = ServiceReason.pick(["Invalid", "Denied", "Missing", "Conflict", "Limited", "Unavailable"])

/**
 * Core holds a call open for at most 25 seconds, inside the installed channel's 30-second idle window.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const maximumWaitMs = 25_000

/**
 * One version of one operation another app provides. `provider` is that app's manifest id.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Target {
  readonly provider: string
  readonly name: string
  readonly version: number
}

/**
 * A call's run as Core reports it. `output` is present only once the run has succeeded and Core has checked the grant
 * again. Keep `provider`, `name`, `version` and `run` to inspect or cancel the call later.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Call<A = Schema.JsonObject> extends Target {
  readonly run: AppCallReply["run"]
  readonly status: AppCallReply["status"]
  readonly output?: A
}

/**
 * The options of one call. `key`, 1 to 119 of `A-Z a-z 0-9 . _ : -`, makes the call idempotent: the same key for the
 * same provider operation yields one run. `waitMs` is how long Core waits for the run to finish before it answers
 * `running`, 25 seconds by default and at most. `output` decodes the provider's output, which otherwise stays a JSON
 * object. `contract` is the operation's `contractDigest` the caller was built against: Core answers `Conflict` instead
 * of calling a provider whose contract changed.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface CallOptions<A> {
  readonly key: string
  readonly waitMs?: number | undefined
  readonly output?: Schema.Decoder<A> | undefined
  readonly contract?: string | undefined
}

/**
 * The reasons a call fails with: Core's refusals, and `Malformed` for an answer or output that does not decode.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export type CallError = ServiceError<typeof reasons.Type | "Malformed">

/**
 * Calls, reads and cancels runs of another app's provided operations. See {@link Apps}.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Client {
  readonly call: <A = Schema.JsonObject>(
    provider: string,
    name: string,
    version: number,
    input: Schema.JsonObject,
    options: CallOptions<A>
  ) => Effect.Effect<Call<A>, CallError>
  readonly inspect: <A = Schema.JsonObject>(
    run: Target & Pick<Call, "run">,
    output?: Schema.Decoder<A>
  ) => Effect.Effect<Call<A>, CallError>
  readonly cancel: (run: Target & Pick<Call, "run">) => Effect.Effect<Call, CallError>
}

type Invoke = (
  resource: string,
  payload: Schema.Json
) => Effect.Effect<Schema.Json, AccessDenied | IssuerUnavailable | Refusal>

// The refusals Core answers with a status rather than a failure body keep their meaning. Anything else is an outage.
const refused = (error: AccessDenied | IssuerUnavailable | Refusal) => {
  if (error instanceof AccessDenied) return new ServiceError({ reason: "Denied" })

  switch (error._tag) {
    case "Invalid":
      return new ServiceError({ reason: "Invalid" })
    case "Missing":
      return new ServiceError({ reason: "Missing" })
    case "Conflict":
    case "StaleRelease":
      return new ServiceError({ reason: "Conflict" })
    case "QuotaExceeded":
      return new ServiceError({ reason: "Limited" })
    default:
      return new ServiceError({ reason: "Unavailable" })
  }
}

/**
 * The calls of one channel, the installed session or a worker lease, given how that channel sends `apps.call`.
 * @internal
 */
export const client = (invoke: Invoke): Client => {
  const send = Effect.fnUntraced(function*<A>(
    target: Target,
    payload: AppCall,
    output?: Schema.Decoder<A>
  ): Effect.fn.Return<Call<A>, CallError> {
    if (!Schema.is(AppCall)(payload)) return yield* new ServiceError({ reason: "Invalid" })

    const { provider, name, version } = target
    const value = yield* invoke(callTarget(provider, { name, version }), payload).pipe(Effect.mapError(refused))
    if (Schema.is(Failure)(value)) {
      return yield* new ServiceError({ reason: Schema.is(reasons)(value.failure) ? value.failure : "Unavailable" })
    }

    const reply = yield* Schema.decodeUnknownEffect(AppCallReply)(value).pipe(
      Effect.mapError(() => new ServiceError({ reason: "Malformed" }))
    )
    const { run, status } = reply
    if (status !== "succeeded") return { provider, name, version, run, status }

    if (!("output" in reply)) return yield* new ServiceError({ reason: "Malformed" })
    const decoded = output
      ? yield* Schema.decodeUnknownEffect(output)(reply.output).pipe(
        Effect.mapError(() => new ServiceError({ reason: "Malformed" }))
      )
      : reply.output as A

    return { provider, name, version, run, status, output: decoded }
  })

  return {
    call: (provider, name, version, input, options) =>
      send(
        { provider, name, version },
        {
          action: "call",
          key: options.key,
          input,
          ...(options.waitMs === undefined ? {} : { waitMs: Math.min(options.waitMs, maximumWaitMs) }),
          ...(options.contract === undefined ? {} : { contract: options.contract })
        },
        options.output
      ),
    inspect: (run, output) => send(run, { action: "inspect", run: run.run }, output),
    cancel: (run) => send(run, { action: "cancel", run: run.run })
  }
}

/**
 * Calls another app's provided operations as this request's owner. The app must declare `apps.call`, and the owner
 * must have linked it to the provider's operation. Each call fails with a `ServiceError`: `Denied` without a link or
 * after revocation, `Missing` when the provider or operation is gone, `Conflict` when the provider changed the
 * operation's contract, `Limited` when the provider is busy, `Malformed` when the output does not match the schema
 * given and `Unavailable` otherwise. Inside a worker handler the same calls go through the run's lease, and the job
 * must declare `apps.call`.
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Apps extends Context.Service<Apps, Client>()("@envoyos/runtime/Apps") {}

/**
 * Builds {@link Apps} over the current installed session.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const make = Effect.gen(function*() {
  const session = yield* InstalledSession

  return Apps.of(client((resource, payload) => session.invoke("apps.call", resource, payload)))
})

/**
 * Provides {@link Apps} per installed request or worker run, beside `services`.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const layer = Layer.effect(Apps, make)

/**
 * Starts a call, or joins the run an earlier call with the same `key` started, and waits up to `waitMs` for it.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const call = Effect.fn("Apps.call")(function*<A = Schema.JsonObject>(
  provider: string,
  name: string,
  version: number,
  input: Schema.JsonObject,
  options: CallOptions<A>
) {
  return yield* (yield* make).call(provider, name, version, input, options)
})

/**
 * Reads a call's run, with its output once it has succeeded.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const inspect = Effect.fn("Apps.inspect")(
  function*<A = Schema.JsonObject>(run: Target & Pick<Call, "run">, output?: Schema.Decoder<A>) {
    return yield* (yield* make).inspect(run, output)
  }
)

/**
 * Asks the provider to stop a call's run. A run that already finished keeps its outcome.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const cancel = Effect.fn("Apps.cancel")(function*(run: Target & Pick<Call, "run">) {
  return yield* (yield* make).cancel(run)
})
