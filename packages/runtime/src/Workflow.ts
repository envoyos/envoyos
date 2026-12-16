/**
 * Replayable, sequential steps inside an installed worker. Keep personal content in the app database.
 * @stability unstable
 * @since 0.0.1
 */
import { JournalAction, JournalReply } from "@envoyos/sdk/Jobs"
import { Cause, Context, Effect, Exit, Option, Schema } from "effect"
import { createHash } from "node:crypto"

/**
 * Report retryable only if the effect did not happen. An uncertain send requires owner review.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class StepFailure extends Schema.TaggedError<StepFailure>()("StepFailure", {
  reason: Schema.Literals(["retryable", "refused", "uncertain", "cancelled"])
}) {}

/** @internal */
export class Suspended extends Schema.TaggedError<Suspended>()("Suspended", {}) {}

/** @internal */
export const journal = Context.Reference<
  ((action: typeof JournalAction.Type) => Effect.Effect<unknown, Error>) | undefined
>("@envoyos/runtime/Workflow/journal", { defaultValue: () => undefined })

const send = Effect.fnUntraced(function*(action: typeof JournalAction.Type) {
  const request = yield* journal
  if (!request || !Schema.is(JournalAction)(action)) return yield* new StepFailure({ reason: "refused" })

  const reply = yield* Schema.decodeUnknownEffect(JournalReply)(yield* request(action))
  if (reply._tag === "Suspended") return yield* new Suspended()
  return reply
})

const digest = (input: Schema.Json) =>
  createHash("sha256").update(
    JSON.stringify(input, (_, value: unknown) =>
      value && typeof value === "object" && !Array.isArray(value)
        ? Object.fromEntries(Object.entries(value).sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0))
        : value)
  ).digest("hex")

const execute = Effect.fnUntraced(function*<A extends Schema.Json, E, R>(
  name: string,
  input: Schema.Json,
  mode: "safe" | "deduplicated" | "external",
  schema: Schema.Codec<A>,
  perform: (key: string) => Effect.Effect<A, E, R>
) {
  const begin = yield* send({ _tag: "Begin", name, mode, digest: digest(input) })
  if (begin._tag === "Recorded") return yield* Schema.decodeUnknownEffect(schema)(begin.result)

  const exit = yield* Effect.exit(Effect.suspend(() => perform(begin.key)))
  if (Exit.isFailure(exit)) {
    const error = Option.getOrUndefined(Cause.findErrorOption(exit.cause))
    // An unclassified provider failure can be replayed with its key. If the budget
    // runs out, settlement leaves the outcome uncertain instead of claiming it failed.
    if (mode === "deduplicated" && !(error instanceof StepFailure)) return yield* Effect.failCause(exit.cause)

    const reason = error instanceof StepFailure ? error.reason : mode === "external" ? "uncertain" : "retryable"

    yield* send({ _tag: "Stop", name, reason })
    return yield* new Suspended()
  }

  const result = yield* Schema.encodeEffect(schema)(exit.value)
  if (Buffer.byteLength(JSON.stringify(result)) > 4096) return yield* new StepFailure({ reason: "refused" })

  yield* send({ _tag: "Commit", name, result })
  return exit.value
})

/**
 * Run a repeatable computation or an app transaction protected by a local receipt.
 * Use a distinct stable name per batch. Completed results must fit in 4096 JSON bytes.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const step = <A extends Schema.Json, E, R>(
  name: string,
  input: Schema.Json,
  schema: Schema.Codec<A>,
  effect: Effect.Effect<A, E, R>
) => execute(name, input, "safe", schema, () => effect)

/**
 * Use only when the provider honors the supplied key for the full run lifetime.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const deduplicated = <A extends Schema.Json, E, R>(
  name: string,
  input: Schema.Json,
  schema: Schema.Codec<A>,
  perform: (key: string) => Effect.Effect<A, E, R>
) => execute(name, input, "deduplicated", schema, perform)

/**
 * Record before a send without provider deduplication. Unclassified failures pause for review.
 * Owner confirmation records null, so this step cannot return provider data.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const external = <E, R>(name: string, input: Schema.Json, effect: Effect.Effect<unknown, E, R>) =>
  execute(name, input, "external", Schema.Null, () => Effect.as(effect, null))

/**
 * Surrender the worker until a stable UTC millisecond instant before the run deadline.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const delayUntil = (name: string, until: number) => Effect.asVoid(send({ _tag: "Delay", name, until }))
