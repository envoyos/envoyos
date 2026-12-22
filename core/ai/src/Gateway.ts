/**
 * One dispatch path for synchronous results, agents, retrieval and streaming.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Database } from "@envoyos/database/Database"
import type { Credentials } from "@envoyos/identity/Credentials"
import type { Principal } from "@envoyos/integrations/Authority"
import type { IntegrationsConfig } from "@envoyos/integrations/IntegrationsConfig"
import * as Embeddings from "@envoyos/protocol/ai/Embeddings"
import * as Generation from "@envoyos/protocol/ai/Generation"
import { Cause, Clock, Effect, Exit, Option, Queue, Ref, Schema, Stream } from "effect"
import type { HttpClient } from "effect/http"

import type { AIConfig } from "./AIConfig.ts"
import type { Attribution } from "./Budgets.ts"
import { finish, reserve, uncharged } from "./budgets/Ledger.ts"
import { type Counts, estimate as price } from "./budgets/Price.ts"
import { AIError, reject } from "./Errors.ts"
import { validators } from "./generation/Structured.ts"
import { access, type GatewayRequest, type Profile, resolve } from "./Models.ts"
import { dispatch, prepare } from "./providers/Transport.ts"

/**
 * Whether a failed generation may have billed. Unknown, conflicting, interrupted and malformed outcomes are
 * `unresolved`; other failures are `uncharged` unless the error already says otherwise.
 * @internal
 */
export const chargeStatus = (error: AIError) =>
  error.charge ??
    (["Unknown", "Conflict", "Interrupted", "Malformed"].includes(error.reason)
      ? "unresolved" as const
      : "uncharged" as const)

type Emit = (chunk: typeof Generation.Chunk.Type) => Effect.Effect<void>

// The provider may already have billed, so a ledger failure here must never read as a safe `Unavailable`.
const settle = (...input: Parameters<typeof finish>) =>
  finish(...input).pipe(Effect.mapError((error) => error instanceof AIError ? error : reject("Unknown")))

type Candidate = { readonly profile: Profile; readonly input: GatewayRequest }

// The longest a stream may run, in milliseconds: the largest profile timeout. Charge reviews wait past it.
const ceiling = 600000

// Try each candidate in order. Only a failure that provably billed nothing moves on, so fallback never charges twice.
const attempt = Effect.fnUntraced(function*(
  principal: Principal,
  app: string,
  candidates: ReadonlyArray<Candidate>,
  source: Attribution,
  checks: Effect.Success<ReturnType<typeof validators>>,
  emit?: Emit
) {
  let index = 0
  let failure: AIError = reject("Unavailable")

  for (const { profile, input } of candidates) {
    const prepared = yield* Effect.result(Effect.gen(function*() {
      const key = yield* access(principal, profile)

      return yield* prepare(profile, input, Boolean(emit), key)
    }))

    if (prepared._tag === "Failure") {
      failure = prepared.failure instanceof AIError ? prepared.failure : reject("Unavailable")
      continue
    }

    const outcome = yield* Effect.uninterruptibleMask((restore) => Effect.gen(function*() {
      const reservation = yield* Effect.result(reserve(principal, app, input, profile, index, source, Boolean(emit)))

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

      // A stream may run long while it keeps sending, so its profile timeout bounds each silence instead.
      const limit = profile.timeoutMs ?? 60000
      const streaming = onText && { onText, idle: limit }
      const total = streaming ? ceiling : limit

      const response = yield* Effect.exit(restore(
        dispatch(prepared.success, input, checks, usage, streaming).pipe(
          Effect.timeoutOrElse({
            duration: total,
            orElse: () => Effect.fail(reject("Unknown", "The reply took longer than " + total / 1000 + " seconds."))
          }),
          Effect.withSpan("AI.dispatch", {
            kind: "client",
            attributes: { app, provider: profile.provider, attempt: index, operation: row.id, revision: row.revision }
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
          receipt: row.id,
          ...(original.detail !== undefined && { detail: original.detail })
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
      index++
      continue
    }

    return { ...outcome, profile }
  }

  return yield* failure
})

// Cut at a UTF-8 character boundary, so the input stays valid text and within `limit` bytes.
const cut = (text: string, limit: number) => {
  const bytes = Buffer.from(text)

  if (bytes.length <= limit) return text

  let end = limit

  while (end > 0 && (bytes[end] & 0xc0) === 0x80) end--

  return bytes.subarray(0, end).toString()
}

const batched = (input: GatewayRequest, profile: Profile, inputs: ReadonlyArray<string>): GatewayRequest => ({
  ...input,
  batch: { inputs: inputs.map((text) => cut(text, profile.context)), dimension: profile.dimension }
})

const run = Effect.fn("AI.generate")(function*(
  principal: Principal,
  app: string,
  request: typeof Generation.GenerationRequest.Type,
  source: Attribution,
  emit?: Emit
) {
  const input = yield* Schema.decodeUnknownEffect(Generation.GenerationRequest, { onExcessProperty: "error" })(request)
    .pipe(
      Effect.mapError(() => reject("Invalid"))
    )

  const candidates = yield* resolve(principal, app, input, Boolean(emit), source.pinnedProfile, source.requireRole)
  const checks = yield* validators(input)

  // An embedding through `generate` probes the model only. Its vector stays behind; `embed` returns vectors.
  const { result: { vectors: _, ...result }, started } = yield* attempt(
    principal,
    app,
    candidates.map((profile) => ({
      profile,
      input: input.mode === "embedding" ? batched(input, profile, [input.prompt]) : input
    })),
    source,
    checks,
    emit
  )

  if (emit) {
    if (!started) yield* emit({ type: "started", id: result.id, profile: result.profile })

    for (const proposal of result.tools) {
      yield* emit({ type: "tool", proposal })
    }
  }

  return result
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
  input: typeof Generation.GenerationRequest.Type,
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
  request: typeof Generation.GenerationRequest.Type,
  source: Attribution = {}
): Effect.Effect<
  typeof Generation.Generation.Type,
  AIError,
  Database | Credentials | HttpClient.HttpClient | AIConfig | IntegrationsConfig
> => run(principal, app, request, source)

/**
 * Embed a batch of inputs in one provider call, under one reservation sized to the input and one idempotency key.
 * The request defaults to the `confidential` privacy class. Only profiles that declare a `dimension` can answer.
 * Fails with `Malformed` when the provider returns a different number of vectors or a vector of another length.
 * Calls the provider, so it must run outside every database transaction.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const embed: (
  principal: Principal,
  app: string,
  request: typeof Embeddings.EmbeddingRequest.Type,
  source?: Attribution
) => Effect.Effect<
  typeof Embeddings.EmbeddingResult.Type,
  AIError,
  Database | Credentials | HttpClient.HttpClient | AIConfig | IntegrationsConfig
> = Effect.fn(
  "AI.embed"
)(
  function*(
    principal: Principal,
    app: string,
    request: typeof Embeddings.EmbeddingRequest.Type,
    source: Attribution = {}
  ) {
    const { inputs, ...fields } = yield* Schema.decodeUnknownEffect(Embeddings.EmbeddingRequest, {
      onExcessProperty: "error"
    })(request).pipe(Effect.mapError(() => reject("Invalid")))

    const input: GatewayRequest = {
      ...fields,
      prompt: inputs[0],
      mode: "embedding",
      privacy: fields.privacy ?? "confidential"
    }
    const resolved = yield* resolve(principal, app, input, false, source.pinnedProfile, source.requireRole)
    const candidates = resolved.flatMap((profile) =>
      profile.dimension === undefined ? [] : [{ profile, dimension: profile.dimension }]
    )

    if (!candidates.length) return yield* reject("Invalid")

    const checks = yield* validators(input)
    const { result, profile } = yield* attempt(
      principal,
      app,
      candidates.map(({ profile }) => ({ profile, input: batched(input, profile, inputs) })),
      source,
      checks
    )
    const dimension = candidates.find((candidate) => candidate.profile === profile)?.dimension

    if (!result.vectors || dimension === undefined) return yield* reject("Malformed")

    return {
      id: result.id,
      vectors: result.vectors,
      dimension,
      profile: result.profile,
      revision: result.revision,
      provider: result.provider,
      model: result.model,
      ...(result.usage ? { usage: result.usage } : {}),
      charge: result.charge,
      reserved: result.reserved,
      cost: result.cost
    }
  },
  Effect.mapError((error) => error instanceof AIError ? error : reject("Unavailable"))
)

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
  request: typeof Generation.GenerationRequest.Type,
  source: Attribution = {}
) =>
  Stream.callback<
    typeof Generation.Chunk.Type,
    never,
    Database | Credentials | HttpClient.HttpClient | AIConfig | IntegrationsConfig
  >(
    (queue) => Effect.gen(function*() {
      const emit: Emit = (chunk) => Queue.offer(queue, chunk).pipe(Effect.asVoid)

      const outcome = yield* Effect.result(run(principal, app, request, source, emit))

      if (outcome._tag === "Success") {
        yield* emit({ type: "completed", result: outcome.success })
      } else {
        const { reason, constraint, receipt, detail } = outcome.failure

        yield* emit({
          type: "failed",
          reason,
          charge: chargeStatus(outcome.failure),
          ...(receipt && { receipt }),
          ...(constraint && { constraint }),
          ...(detail && { detail })
        })
      }

      yield* Queue.end(queue)
    }),
    { bufferSize: 8 }
  )
