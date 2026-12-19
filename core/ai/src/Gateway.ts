/**
 * One dispatch path for synchronous results, agents, retrieval and streaming.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Database } from "@envoyos/database/Database"
import type { Credentials } from "@envoyos/identity/Credentials"
import type { Principal } from "@envoyos/integrations/Authority"
import * as AI from "@envoyos/protocol/AI"
import { Cause, Clock, Effect, Exit, Option, Queue, Ref, Schema, Stream } from "effect"

import type { Attribution } from "./Budgets.ts"
import { finish, reserve, uncharged } from "./budgets/Ledger.ts"
import { type Counts, estimate as price } from "./budgets/Price.ts"
import { AIError, reject } from "./Errors.ts"
import { validators } from "./generation/Structured.ts"
import { access, resolve } from "./Models.ts"
import { dispatch, prepare } from "./providers/Transport.ts"

/** @internal */
export const chargeStatus = (error: AIError) =>
  error.charge ??
    (["Unknown", "Conflict", "Interrupted", "Malformed"].includes(error.reason)
      ? "unresolved" as const
      : "uncharged" as const)

type Emit = (chunk: typeof AI.chunk.Type) => Effect.Effect<void>

// The provider may already have billed, so a ledger failure here must never read as a safe `Unavailable`.
const settle = (...input: Parameters<typeof finish>) =>
  finish(...input).pipe(Effect.mapError((error) => error instanceof AIError ? error : reject("Unknown")))

const run = Effect.fn("AI.generate")(function*(
  principal: Principal,
  app: string,
  request: typeof AI.request.Type,
  source: Attribution,
  emit?: Emit
) {
  const input = yield* Schema.decodeUnknownEffect(AI.request, { onExcessProperty: "error" })(request).pipe(
    Effect.mapError(() => reject("Invalid"))
  )

  const candidates = yield* resolve(principal, app, input, Boolean(emit), source.pinnedProfile, source.requireRole)
  const checks = yield* validators(input)

  let attempt = 0
  let failure: AIError = reject("Unavailable")

  for (const profile of candidates) {
    const prepared = yield* Effect.result(Effect.gen(function*() {
      const key = yield* access(principal, profile)

      return yield* prepare(profile, input, Boolean(emit), key)
    }))

    if (prepared._tag === "Failure") {
      failure = prepared.failure instanceof AIError ? prepared.failure : reject("Unavailable")
      continue
    }

    const outcome = yield* Effect.uninterruptibleMask((restore) => Effect.gen(function*() {
      const reservation = yield* Effect.result(reserve(principal, app, input, profile, attempt, source, Boolean(emit)))

      if (reservation._tag === "Failure") {
        const error = reservation.failure

        // A full profile reserves nothing. The next candidate has its own concurrency limit.
        if (error instanceof AIError && error.reason === "Limited") return { retry: error } as const

        return yield* Effect.fail(error)
      }

      const row = reservation.success
      const metadata = {
        id: row.id,
        profile: row.profile,
        revision: row.revision,
        provider: row.provider,
        model: row.model,
        reserved: row.reserved
      }

      let first: number | null = null
      const usage = yield* Ref.make<Counts | undefined>(undefined)

      const onText = emit ?
        Effect.fnUntraced(function*(text: string) {
          if (first === null) {
            first = yield* Clock.currentTimeMillis

            yield* emit({ type: "started", id: row.id, profile: row.profile })
          }

          yield* emit({ type: "text", text })
        }) :
        undefined

      const response = yield* Effect.exit(restore(
        dispatch(prepared.success, input, checks, usage, onText).pipe(
          Effect.timeout(profile.timeoutMs ?? 60000),
          Effect.withSpan("AI.dispatch", {
            kind: "client",
            attributes: { app, provider: profile.provider, attempt, operation: row.id, revision: row.revision }
          }),
          Effect.mapError((error) => error instanceof AIError ? error : reject("Unknown"))
        )
      ))

      if (Exit.isFailure(response)) {
        const original = Option.getOrElse(Cause.findErrorOption(response.cause), () => reject("Interrupted"))
        const reason = first !== null && uncharged(original.reason) ? "Unknown" : original.reason

        // A rejected, cut-off or interrupted answer settles at the usage the provider reported before it ended.
        const cost = yield* settle(
          row.id,
          profile,
          first,
          uncharged(reason) ? { input: 0, output: 0, cached: 0, tools: 0, reasoning: 0 } : yield* Ref.get(usage),
          reason
        )
        const error = new AIError({
          reason,
          charge: uncharged(reason) ? "uncharged" : cost === null ? "unresolved" : "settled",
          receipt: row.id
        })

        // Only failures the provider provably did not bill move on. Others could charge twice.
        if (first === null && (error.reason === "Limited" || error.reason === "Unavailable")) {
          return { retry: error } as const
        }

        if (Cause.hasInterrupts(response.cause) || Cause.hasDies(response.cause)) {
          return yield* Effect.failCause(response.cause)
        }
        return yield* error
      }

      const { counts, payload } = response.value
      const cost = yield* settle(row.id, profile, first ?? (yield* Clock.currentTimeMillis), counts)

      return {
        result: {
          ...metadata,
          ...payload,
          ...(counts ? { usage: counts } : {}),
          cost,
          charge: cost === null ? "unresolved" as const : "settled" as const
        },
        started: first !== null
      } as const
    }))

    if (outcome.retry) {
      failure = outcome.retry
      attempt++
      continue
    }

    const result = outcome.result

    if (emit) {
      if (!outcome.started) yield* emit({ type: "started", id: result.id, profile: result.profile })

      for (const proposal of result.tools) {
        yield* emit({ type: "tool", proposal })
      }
    }

    return result
  }

  return yield* failure
}, Effect.mapError((error) => error instanceof AIError ? error : reject("Unavailable")))

/**
 * Quote the maximum charge without accessing credentials, calling the provider or holding capacity.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const estimate = Effect.fn("AI.estimate")(function*(
  principal: Principal,
  app: string,
  input: typeof AI.request.Type,
  source: Attribution = {}
) {
  const [profile] = yield* resolve(principal, app, input, false, source.pinnedProfile, source.requireRole)

  const quote = yield* price(profile, input)

  return {
    profile: profile.name,
    revision: profile.revision,
    provider: profile.provider,
    estimatedCost: quote.reserved,
    ...quote
  }
}, Effect.mapError((error) => error instanceof AIError ? error : reject("Unavailable")))

/**
 * Generate a typed response after reserving the maximum cost under every applicable limit.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const generate = (
  principal: Principal,
  app: string,
  request: typeof AI.request.Type,
  source: Attribution = {}
): Effect.Effect<typeof AI.result.Type, AIError, Database | Credentials> => run(principal, app, request, source)

/**
 * Stream validated proposals and text deltas. Closing the stream interrupts the HTTP request.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const stream = (
  principal: Principal,
  app: string,
  request: typeof AI.request.Type,
  source: Attribution = {}
) =>
  Stream.callback<typeof AI.chunk.Type, never, Database | Credentials>((queue) => Effect.gen(function*() {
    const emit: Emit = (chunk) => Queue.offer(queue, chunk).pipe(Effect.asVoid)

    const outcome = yield* Effect.result(run(principal, app, request, source, emit))

    if (outcome._tag === "Success") {
      yield* emit({ type: "completed", result: outcome.success })
    } else {
      const { reason, constraint, receipt } = outcome.failure

      yield* emit({
        type: "failed",
        reason,
        charge: chargeStatus(outcome.failure),
        ...(receipt && { receipt }),
        ...(constraint && { constraint })
      })
    }

    yield* Queue.end(queue)
  }), { bufferSize: 8 })
