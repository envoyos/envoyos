/**
 * Owner-assigned roles. Keys identify a logical operation and must survive transport retries.
 * @stability unstable
 * @since 0.0.1
 */
import { Context, Effect, Layer, Schema, Stream } from "effect"

import { BudgetConstraint } from "./Errors.ts"
import { modelName, Uuid } from "./Identifiers.ts"

const count = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 1000000000000 }))
const positive = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 10000000 }))

/**
 * Supported model providers with independent credentials.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Provider = Schema.Literals([
  "openai",
  "anthropic",
  "google",
  "openrouter",
  "cloudflare",
  "ollama",
  "compatible"
])

/**
 * Maximum disclosure authorized by the caller.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Privacy = Schema.Literals(["public", "internal", "confidential", "private", "restricted"])

/**
 * Image formats a prompt may attach.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ImageMediaType = Schema.Literals(["image/jpeg", "image/png", "image/webp"])

/**
 * A tool the model may propose to call. `input` is a JSON Schema object.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Tool = Schema.Struct({
  name: modelName,
  description: Schema.String,
  input: Schema.JsonObject.annotate({ description: "Open by design: a JSON Schema document for the tool's arguments." })
})

/**
 * Every safe failure category a service may report. Each service narrows it to its own subset, and the runtime reads
 * a reason outside that subset as `Unavailable`.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ServiceReason = Schema.Literals([
  "Invalid",
  "Denied",
  "Unavailable",
  "Limited",
  "Conflict",
  "Unpriced",
  "Budget",
  "Malformed",
  "Interrupted",
  "Unknown",
  "NotConfigured",
  "Missing",
  "Reauthorize",
  "IdentityChanged",
  "UnsupportedScope"
])

const serviceFields = {
  charge: Schema.optionalKey(Schema.Literals(["uncharged", "settled", "unresolved"])),
  receipt: Schema.optionalKey(Schema.String),
  constraint: Schema.optionalKey(BudgetConstraint),
  detail: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(200))),
  reason: ServiceReason
}

/**
 * Safe failure categories. An uncertain operation may already have incurred a charge. `charge` is `uncharged` when the
 * attempt cost nothing, `settled` when it was charged at reported usage and `unresolved` while the charge awaits
 * owner review. `detail` is the provider's short explanation of a refusal, such as an unknown model ID, with
 * credentials and the prompt removed. `Reason` is the subset a service declares, so a `catchTag` on its error narrows without a cast. The
 * constructor infers it from the `reason` it is given.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class ServiceError<Reason extends typeof ServiceReason.Type = typeof ServiceReason.Type>
  extends Schema.TaggedError<ServiceError>()("ServiceError", serviceFields)
{
  declare readonly reason: Reason

  // oxlint-disable-next-line no-useless-constructor -- the typed parameter infers `Reason` from the given reason.
  constructor(
    props: Omit<Schema.Struct.MakeIn<typeof serviceFields>, "reason"> & { readonly reason: Reason },
    options?: Schema.MakeOptions
  ) {
    super(props, options)
  }
}

/**
 * The reasons an `Intelligence` call fails with: the gateway's failures and an unassigned role.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const IntelligenceReason = ServiceReason.pick([
  "Invalid",
  "Denied",
  "Unavailable",
  "Limited",
  "Conflict",
  "Unpriced",
  "Budget",
  "Malformed",
  "Interrupted",
  "Unknown",
  "NotConfigured"
])

/**
 * The answer to a non-streamed call that failed. It carries the `ServiceError` fields under `failure`.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Failure = Schema.Struct({
  failure: ServiceError.fields.reason,
  charge: ServiceError.fields.charge,
  receipt: ServiceError.fields.receipt,
  constraint: ServiceError.fields.constraint,
  detail: ServiceError.fields.detail
})

const assignment = Schema.Struct({
  profile: modelName,
  revision: Schema.Int.check(Schema.isGreaterThan(0))
})

/**
 * Maximum cost is in millionths of a dollar. The caller must classify each input.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Prompt = Schema.Struct({
  role: modelName,
  assignment: Schema.optionalKey(assignment),
  key: modelName,
  input: Schema.NonEmptyString,
  privacy: Privacy,
  maxOutputTokens: Schema.optionalKey(Schema.Int),
  system: Schema.optionalKey(Schema.NonEmptyString.check(Schema.isMaxLength(100000))),
  maxCost: Schema.optionalKey(Schema.Int),
  image: Schema.optionalKey(Schema.Struct({
    mime: ImageMediaType,
    base64: Schema.NonEmptyString.check(Schema.isMaxLength(6666668))
  })),
  tools: Schema.optionalKey(Schema.Array(Tool))
})

/**
 * A tool call the model proposed. The application decides whether to run it.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Proposal = Schema.Struct({
  id: Schema.String,
  name: modelName,
  input: Schema.JsonObject.annotate({
    description: "Open by design: the arguments the model proposed. Check them against the tool's input schema."
  })
})

/**
 * Token counts reported by the provider.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const TokenUsage = Schema.Struct({
  input: Schema.Int,
  output: Schema.Int,
  cached: Schema.Int,
  cacheWrite: Schema.optionalKey(Schema.Int),
  reasoning: Schema.Int
})

/**
 * A null cost means the provider charge still needs reconciliation. `reserved` and `cost` are in microdollars.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Generation = Schema.Struct({
  model: Schema.NonEmptyString,
  charge: Schema.Literals(["settled", "unresolved"]),
  id: Uuid,
  profile: modelName,
  revision: positive,
  provider: Provider,
  text: Schema.String,
  object: Schema.optionalKey(
    Schema.Json.annotate({ description: "Open by design: structured output shaped by the caller's JSON Schema." })
  ),
  image: Schema.optionalKey(Schema.String),
  tools: Schema.Array(Proposal),
  usage: Schema.optionalKey(TokenUsage),
  reserved: count,
  cost: Schema.NullOr(count)
})

/**
 * The wire form of a streamed generation. Text and proposals are provisional until a completed frame arrives. A
 * stream ends with either `completed` or `failed`. A `failed` frame carries the `ServiceError` reason, the charge,
 * for a budget the constraint and, when the provider explained a refusal, its sanitized `detail`.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Chunk = Schema.Union([
  Schema.Struct({ type: Schema.Literal("started"), id: Uuid, profile: modelName }),
  Schema.Struct({ type: Schema.Literal("text"), text: Schema.String }),
  Schema.Struct({ type: Schema.Literal("tool"), proposal: Proposal }),
  Schema.Struct({ type: Schema.Literal("completed"), result: Generation }),
  Schema.Struct({
    type: Schema.Literal("failed"),
    reason: ServiceError.fields.reason,
    charge: Schema.Literals(["uncharged", "settled", "unresolved"]),
    receipt: Schema.optionalKey(Uuid),
    constraint: Schema.optionalKey(BudgetConstraint),
    detail: ServiceError.fields.detail
  })
])

/**
 * A frame `Intelligence.stream` delivers. The service turns a `failed` chunk into a stream failure, so a frame is
 * never `failed`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Frame = Exclude<typeof Chunk.Type, { readonly type: "failed" }>

/**
 * Estimated context capacity in tokens. Estimated cost and maximum charges in millionths of a dollar.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Estimate = Schema.Struct({
  profile: Schema.String,
  revision: Schema.Int,
  provider: Schema.String,
  estimated: Schema.Int,
  estimatedCost: Schema.Int,
  reserved: Schema.Int
})

const window = Schema.Struct({
  spentMicros: Schema.Int,
  capMicros: Schema.NullOr(Schema.Int),
  paused: Schema.Boolean
})

/**
 * Current assignment, installation-wide UTC budget windows and role-specific settled history.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Usage = Schema.Struct({
  model: Schema.NullOr(Schema.String),
  assignment: Schema.optionalKey(assignment),
  day: window,
  month: window,
  history: Schema.Array(Schema.Struct({
    day: Schema.String,
    model: Schema.String,
    calls: Schema.Int,
    costMicros: Schema.Int
  }))
})

type Request = typeof Prompt.Type
type Result<A> = Effect.Effect<A, ServiceError<typeof IntelligenceReason.Type>>

/**
 * Bind to one installed request. Interrupt a stream to cancel the upstream request.
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Intelligence extends Context.Service<Intelligence, {
  readonly availability: (role: string) => Result<boolean>
  readonly estimate: (input: Request) => Result<typeof Estimate.Type>
  readonly usage: (role: string, days: number) => Result<typeof Usage.Type>
  readonly generate: (input: Request, schema?: Schema.JsonObject) => Result<typeof Generation.Type>
  readonly stream: (input: Request) => Stream.Stream<Frame, ServiceError<typeof IntelligenceReason.Type>>
  readonly embed: (input: Request) => Result<ReadonlyArray<number>>
  readonly structured: (input: Request, schema: Schema.JsonObject) => Result<Schema.Json>
}>()("@envoyos/sdk/Intelligence") {}

/**
 * Compile the wire schema and validate the returned object locally, including refinements.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const generateObject = Effect.fn("Intelligence.generateObject")(function*<S extends Schema.Decoder<unknown>>(
  input: Request,
  schema: S
) {
  const service = yield* Intelligence
  const document = yield* Effect.try({
    try: () => {
      const document = Schema.toJsonSchemaDocument(schema)
      return Schema.decodeUnknownSync(Schema.JsonObject)({
        ...document.schema,
        ...(Object.keys(document.definitions).length ? { $defs: document.definitions } : {})
      })
    },
    catch: (error) => new ServiceError({ reason: "Invalid", detail: String(error).slice(0, 200) })
  })
  const object = yield* service.structured(input, document)
  return yield* Schema.decodeUnknownEffect(schema)(object).pipe(
    Effect.mapError((error) => new ServiceError({ reason: "Malformed", detail: error.message.slice(0, 200) }))
  )
})

/**
 * Process in order with a caller-provided key per item. Each item reserves its own budget.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const embedMany = Effect.fn("Intelligence.embedMany")(function*(inputs: ReadonlyArray<Request>) {
  const service = yield* Intelligence
  return yield* Effect.forEach(inputs, (input) => service.embed(input))
})

/**
 * Evaluate against an app-owned rubric with the same role and budget enforcement as generation.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const evaluate = (input: Request, rubric: string) =>
  generateObject(
    {
      ...input,
      input: JSON.stringify({
        instructions: "Score the candidate against this rubric from 0 to 1.",
        rubric,
        candidate: input.input
      })
    },
    Schema.Struct({
      score: Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 1 })),
      explanation: Schema.String
    })
  )

/**
 * Deterministic role responses for application tests. `vectors` answers `embed` per role. Missing roles remain
 * unconfigured.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export function testLayer(
  roles: Readonly<Record<string, typeof Generation.Type | ServiceError<typeof IntelligenceReason.Type>>>,
  vectors: Readonly<Record<string, ReadonlyArray<number>>> = {}
) {
  const generate = (input: Request) => {
    const result = Object.hasOwn(roles, input.role) ? roles[input.role] : undefined
    if (!result) return Effect.fail(new ServiceError({ reason: "NotConfigured" }))
    return result instanceof ServiceError ? Effect.fail(result) : Effect.succeed(result)
  }

  return Layer.succeed(Intelligence, {
    generate,
    usage: (role) => {
      const response = Object.hasOwn(roles, role) ? roles[role] : undefined
      if (response instanceof ServiceError) return Effect.fail(response)

      const window = { spentMicros: 0, capMicros: null, paused: false }

      return Effect.succeed({
        model: response?.model ?? null,
        ...(response ? { assignment: { profile: response.profile, revision: response.revision } } : {}),
        day: window,
        month: window,
        history: []
      })
    },
    availability: (role) => Effect.succeed(Object.hasOwn(roles, role)),
    estimate: (input) =>
      Effect.map(generate(input), ({ profile, revision, provider, reserved, cost }) => ({
        profile,
        revision,
        provider,
        reserved,
        estimated: 0,
        estimatedCost: cost ?? reserved
      })),
    structured: (input) =>
      Effect.flatMap(
        generate(input),
        (result) =>
          result.object === undefined
            ? Effect.fail(new ServiceError({ reason: "Malformed" }))
            : Effect.succeed(result.object)
      ),
    embed: (input) =>
      Object.hasOwn(vectors, input.role)
        ? Effect.succeed(vectors[input.role])
        : Effect.flatMap(generate(input), () => Effect.fail(new ServiceError({ reason: "Malformed" }))),
    stream: (input) => Stream.unwrap(Effect.map(generate(input), (result) => Stream.fromArray<Frame>([
      { type: "started", id: result.id, profile: result.profile },
      { type: "text", text: result.text },
      ...result.tools.map((proposal) => ({ type: "tool" as const, proposal })),
      { type: "completed", result }
    ])))
  })
}
