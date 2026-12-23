/**
 * Release declarations and outbound worker protocol. All times use milliseconds.
 * @stability unstable
 * @since 0.0.1
 */
import { JsonSchema, Schema, SchemaRepresentation } from "effect"

import { capability, JobOperation } from "./Capability.ts"
import { applicationId, InstallationId, ObjectId, operationName, PrincipalId, RunId, Uuid } from "./Identifiers.ts"
import { ServiceReason } from "./Intelligence.ts"

const contract = Schema.JsonObject.check(Schema.makeFilter((schema) => {
  if (JSON.stringify(schema).length > 65536) return "Job schema too large"

  try {
    SchemaRepresentation.fromJsonSchemaDocument(JsonSchema.fromSchemaDraft2020_12(schema))
    return true
  } catch {
    return "Invalid job schema"
  }
}))

const version = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 2147483647 }))

/**
 * Zoned calendar, anchored interval or absolute UTC millisecond instant.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ScheduleRule = Schema.Union([
  Schema.Struct({
    kind: Schema.Literal("cron"),
    expression: Schema.NonEmptyString.check(Schema.isMaxLength(128)),
    timezone: Schema.NonEmptyString.check(Schema.isMaxLength(128))
  }),
  Schema.Struct({
    kind: Schema.Literal("interval"),
    everyMs: Schema.Int.check(Schema.isBetween({ minimum: 1000, maximum: 31536000000 }))
  }),
  Schema.Struct({ kind: Schema.Literal("once"), at: Schema.Int.check(Schema.isGreaterThan(0)) })
])

const missed = Schema.Literals(["skip", "catch_up_once", "catch_up_all"])
const limit = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 50 }))
const expiry = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 31536000000 }))
const recurring = ScheduleRule.check(Schema.makeFilter((rule) => rule.kind !== "once" || "Expected a recurring rule"))

/**
 * Signed job contracts. A release can only request capabilities granted by the owner.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Declaration = Schema.Struct({
  name: capability,
  version,
  input: contract,
  output: contract,
  timeout: Schema.Int.check(Schema.isBetween({ minimum: 1000, maximum: 86400000 })),
  attempts: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 10 })),
  concurrency: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 32 })),
  /** Run once per UTC interval while a worker is connected. The input must accept an empty object. */
  intervalMinutes: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 1440 }))),
  retrySafe: Schema.optionalKey(Schema.Boolean),
  /** Permit the authenticated application backend to dispatch its own committed intents. */
  outbox: Schema.optionalKey(Schema.Boolean),
  recurring: Schema.optionalKey(Schema.Struct({
    rule: recurring,
    misfire: Schema.optionalKey(missed),
    catchUpLimit: Schema.optionalKey(limit),
    expiresAfterMs: Schema.optionalKey(expiry)
  })),
  optionalCapabilities: Schema.optionalKey(Schema.Array(capability)),
  capabilities: Schema.optionalKey(Schema.Array(capability))
}).check(Schema.makeFilter((job) => {
  if (job.intervalMinutes && job.recurring) return "Only one recurring rule is allowed"
  if (!job.intervalMinutes && !job.recurring) return true
  if (
    job.recurring && job.capabilities?.includes("notifications.send") &&
    (!job.recurring.misfire || !job.recurring.expiresAfterMs)
  ) {
    return "Scheduled notifications require an expiry and a missed-run policy"
  }
  const schema = SchemaRepresentation.fromJsonSchemaDocument(JsonSchema.fromSchemaDraft2020_12(job.input))
  return Schema.is(schema)({}) || "Periodic jobs must accept an empty input object"
}))

/**
 * Each name resolves to one version in the active release.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Declarations = Schema.Array(Declaration).check(Schema.isMaxLength(128))

// Where a JSON Schema keyword keeps subschemas: its value, each entry of a map or each item of a list. Every other
// keyword's value is data, such as `enum`, `const` or `required`, and a property named like a keyword is never one.
const nesting = (keyword: string): "schema" | "map" | "list" | undefined => {
  switch (keyword) {
    case "items":
    case "additionalProperties":
    case "not":
    case "if":
    case "then":
    case "else":
    case "contains":
    case "propertyNames":
    case "unevaluatedItems":
    case "unevaluatedProperties":
      return "schema"
    case "properties":
    case "patternProperties":
    case "$defs":
    case "dependentSchemas":
      return "map"
    case "allOf":
    case "anyOf":
    case "oneOf":
    case "prefixItems":
      return "list"
    default:
      return undefined
  }
}

const isObject = (value: Schema.Json): value is Schema.JsonObject =>
  value !== null && typeof value === "object" && !Array.isArray(value)

const omitKeywords = (schema: Schema.Json, keywords: ReadonlyArray<string>): Schema.Json => {
  if (!isObject(schema)) return schema

  const omit = (item: Schema.Json) => omitKeywords(item, keywords)

  return Object.fromEntries(
    Object.entries(schema).filter(([key]) => !keywords.includes(key)).map(([key, value]) => {
      switch (nesting(key)) {
        case "schema":
          return [key, omit(value)]
        case "list":
          return [key, Array.isArray(value) ? value.map(omit) : value]
        case "map":
          return [
            key,
            isObject(value)
              ? Object.fromEntries(Object.entries(value).map(([name, item]) => [name, omit(item)]))
              : value
          ]
        default:
          return [key, value]
      }
    })
  )
}

// The JSON Schema 2020-12 meta-data vocabulary and `$comment`. They describe a contract and never decide what it
// accepts.
const annotations: ReadonlyArray<string> = [
  "title",
  "description",
  "default",
  "deprecated",
  "readOnly",
  "writeOnly",
  "examples",
  "$comment"
]

/**
 * A job contract without its annotations: titles, descriptions, defaults, examples and the other JSON Schema
 * meta-data keywords. Two contracts that accept the same values but are documented differently are equal here.
 * @stability unstable
 * @category encoding
 * @since 0.0.1
 */
export const withoutAnnotations = (schema: Schema.JsonObject): Schema.JsonObject =>
  omitKeywords(schema, annotations) as Schema.JsonObject

// Core checks a job's input and output, and never runs a publisher's regular expression, so a contract carries no
// `pattern`. Every other check stays.
const document = (schema: Schema.Top) => {
  const { schema: root, definitions } = Schema.toJsonSchemaDocument(schema)

  return Schema.decodeUnknownSync(Schema.JsonObject)(omitKeywords({
    ...root,
    ...(Object.keys(definitions).length ? { $defs: definitions } : {})
  } as Schema.Json, ["pattern"]))
}

/**
 * Convert Effect schemas to draft 2020-12 contracts before signing a release. The contracts keep every check but
 * `pattern`: Core never evaluates an application's regular expressions, so a branded ID such as `Uuid` keeps its type,
 * `format` and length bounds in the job contract, and the job's own Effect schema checks the rest.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function make(
  config: Omit<typeof Declaration.Type, "input" | "output"> & {
    readonly input: Schema.Top
    readonly output: Schema.Top
  }
) {
  return Schema.decodeUnknownSync(Declaration)({
    ...config,
    input: document(config.input),
    output: document(config.output)
  })
}

/**
 * Submissions retain a stable caller key through transport failures.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Submission = Schema.Struct({
  job: capability,
  version,
  key: Schema.String.check(Schema.isPattern(/^[A-Za-z0-9._:-]{1,160}$/)),
  input: Schema.Json
})

/**
 * Maximum time between successful lease renewals in milliseconds.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const leaseMs = 45_000

const id = Uuid

/**
 * States visible while a durable run waits, executes or reaches a final outcome.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const JobStatus = Schema.Literals([
  "queued",
  "dispatching",
  "waiting_capacity",
  "waiting_signal",
  "waiting_approval",
  "running",
  "retrying",
  "reconciling",
  "cancelling",
  "cancelled",
  "completed",
  "failed",
  "timed_out"
])

/**
 * The run ID stays fixed across retries. A generation identifies one lease. `owner` is the actor the run acts for.
 * `caller` is set when another app called a provided operation, and names that app and the operation version.
 * `intent` is set when the owner sent an item to this app through Home.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Assignment = Schema.Struct({
  owner: PrincipalId,
  installation: InstallationId,
  schedule: Schema.optionalKey(Schema.Struct({ id, revision: version, scheduledAt: Schema.NullOr(Schema.Int) })),
  tool: Schema.optionalKey(Schema.Struct({ client: id, tool: Schema.String, write: Schema.Boolean })),
  telegram: Schema.optionalKey(Schema.Struct({ link: id, photo: Schema.optionalKey(Schema.Literal(true)) })),
  caller: Schema.optionalKey(Schema.Struct({
    installation: InstallationId,
    app: applicationId,
    operation: operationName,
    version
  })),
  intent: Schema.optionalKey(Schema.Struct({
    id,
    source: Schema.Union([applicationId, Schema.Literal("home")]),
    action: Schema.Literals(["share", "capture"])
  })),
  id: RunId,
  generation: version,
  job: capability,
  version,
  input: Schema.Json,
  deadline: Schema.Int,
  traceId: Schema.NullOr(Schema.String),
  parentSpanId: Schema.NullOr(Schema.String)
})

/**
 * One granted assignment on the worker wire, with the installation revision and restore generation it was granted
 * under. The runtime keeps both and hands only the `Assignment` to application code.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Lease = Schema.Struct({
  ...Assignment.fields,
  installationRevision: version,
  restoreGeneration: version
})

/**
 * One worker advertises its free slots. The availability cursor never authorizes a run.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Availability = Schema.Struct({
  capacity: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 32 })),
  observed: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))
})

/**
 * A wake with no assignments asks the coordinator to check again.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Batch = Schema.Struct({
  generation: Availability.fields.observed,
  assignments: Schema.Array(Lease).check(Schema.isMaxLength(8))
})

const lease = { id: RunId, generation: version }
const step = Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9._:-]{0,95}$/))

/**
 * A step starts before application code runs. Only a confirmed result permits advancement.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const JournalAction = Schema.Union([
  Schema.TaggedStruct("Begin", {
    name: step,
    mode: Schema.Literals(["safe", "deduplicated", "external"]),
    digest: Schema.String.check(Schema.isPattern(/^[a-f0-9]{64}$/))
  }),
  Schema.TaggedStruct("Delay", { name: step, until: Schema.Int }),
  Schema.TaggedStruct("Commit", { name: step, result: Schema.Json }),
  Schema.TaggedStruct("Stop", {
    name: step,
    reason: Schema.Literals(["retryable", "refused", "uncertain", "cancelled"])
  })
])

/**
 * Keys remain stable across attempts. A paused assignment has surrendered its slot.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const JournalReply = Schema.Union([
  Schema.TaggedStruct("Execute", { key: Schema.NonEmptyString }),
  Schema.TaggedStruct("Recorded", { result: Schema.Json }),
  Schema.TaggedStruct("Suspended", {})
])

/**
 * The reason a job gives when it fails on purpose: at most 1 KiB of UTF-8, shown to whoever called the job, such as an
 * MCP client, so it must never carry secrets or personal data the caller may not see.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const FailureMessage = Schema.String.check(
  Schema.isMinLength(1),
  Schema.makeFilter((message) => new TextEncoder().encode(message).byteLength <= 1024)
)

/**
 * Every request is authenticated using the installed backend credential. `protocol` is the installed protocol
 * version, `Installation.protocol`. The host answers `Installation.Unsupported` for any other version.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Command = Schema.Struct({
  // Installation imports this module through Application, so the version literal cannot be imported from it.
  protocol: Schema.Literal(1),
  installation: InstallationId,
  application: Schema.String,
  release: Schema.String,
  worker: id,
  operation: Schema.Union([
    Schema.TaggedStruct("Claim", { availability: Schema.optionalKey(Availability) }),
    Schema.TaggedStruct("Renew", lease),
    Schema.TaggedStruct("Journal", { ...lease, action: JournalAction }),
    Schema.TaggedStruct("Deliver", { owner: id, revision: version, request: Submission }),
    Schema.TaggedStruct("Service", {
      ...lease,
      capability: JobOperation,
      resource: Schema.String,
      payload: Schema.Json
    }),
    Schema.TaggedStruct("Complete", { ...lease, output: Schema.Json }),
    Schema.TaggedStruct("Fail", { ...lease, retry: Schema.Boolean, message: Schema.optionalKey(FailureMessage) })
  ])
})

/**
 * Safe run view for an authenticated installation.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Result = Schema.Struct({
  id: RunId,
  job: capability,
  version,
  status: JobStatus,
  progress: Schema.Int,
  output: Schema.Json,
  failure: Schema.NullOr(Schema.String)
})

/**
 * The reasons a job or timer call fails with. A busy job reads as `Limited` and an expired one as `Conflict`.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const JobReason = ServiceReason.pick(["Invalid", "Conflict", "Missing", "Denied", "Limited", "Unavailable"])

/**
 * A one-off delivery requires an explicit lateness budget. Recurring maintenance defaults to latest only.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Timer = Schema.Struct({
  ...Submission.fields,
  rule: ScheduleRule,
  misfire: Schema.optionalKey(missed),
  catchUpLimit: Schema.optionalKey(limit),
  expiresAfterMs: Schema.optionalKey(expiry)
}).check(
  Schema.makeFilter((timer) =>
    timer.rule.kind !== "once" || (timer.misfire !== undefined && timer.expiresAfterMs !== undefined) ||
    "Choose an expiry and a missed-run policy for a one-off delivery"
  )
)

/**
 * App-scoped schedule operations. The service supplies the actor and installation.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const TimerCommand = Schema.Union([
  Schema.TaggedStruct("Register", { timer: Timer }),
  Schema.TaggedStruct("Replace", { timer: Timer, revision: version }),
  Schema.TaggedStruct("CancelTimer", { key: Submission.fields.key, revision: version }),
  Schema.TaggedStruct("InspectTimer", { key: Submission.fields.key }),
  Schema.TaggedStruct("PreviewTimer", { rule: ScheduleRule })
])

/**
 * The committed cursor and revision. No arguments or authorization proofs are returned.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const TimerStatus = Schema.Struct({
  id,
  revision: version,
  job: capability,
  paused: Schema.Boolean,
  deleted: Schema.Boolean,
  nextAt: Schema.NullOr(Schema.Int),
  rule: ScheduleRule,
  misfire: missed,
  expiresAfterMs: Schema.NullOr(Schema.Int),
  lastSkippedAt: Schema.NullOr(Schema.Int),
  skipReason: Schema.NullOr(Schema.String)
})

/**
 * Each row of the app-owned public.envoyos_restore view supplies one future timer
 * or identifies one pending outbox row. File IDs refer to this installation's objects.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const RestoreWork = Schema.Union([
  Schema.TaggedStruct("Timer", { timer: Timer, files: Schema.Array(ObjectId) }),
  Schema.TaggedStruct("Intent", { id, files: Schema.Array(ObjectId) })
])
