/**
 * Release declarations and outbound worker protocol. All times use milliseconds.
 * @stability unstable
 * @since 0.0.1
 */
import { JsonSchema, Schema, SchemaRepresentation } from "effect"

import { capability } from "./Capability.ts"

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
const job = capability.check(
  Schema.makeFilter((name) =>
    !["report.generate", "search.repair", "image.checksum", "demo.echo"].includes(name) || "Reserved job name"
  )
)

/**
 * Signed job contracts. A release can only request capabilities granted by the owner.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Declaration = Schema.Struct({
  name: job,
  version,
  input: contract,
  output: contract,
  timeout: Schema.Int.check(Schema.isBetween({ minimum: 1000, maximum: 86400000 })),
  attempts: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 10 })),
  concurrency: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 32 })),
  /** Run once per UTC interval while a worker is connected. The input must accept an empty object. */
  intervalMinutes: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 1440 }))),
  optionalCapabilities: Schema.optionalKey(Schema.Array(capability)),
  capabilities: Schema.optionalKey(Schema.Array(capability))
}).check(Schema.makeFilter((job) => {
  if (!job.intervalMinutes) return true
  const schema = SchemaRepresentation.fromJsonSchemaDocument(JsonSchema.fromSchemaDraft2020_12(job.input))
  return Schema.is(schema)({}) || "Periodic jobs must accept an empty input object"
}))

/**
 * Each name resolves to one version in the active release.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Declarations = Schema.Array(Declaration).check(Schema.isMaxLength(64))

const document = (schema: Schema.Top) => {
  const { schema: root, definitions } = Schema.toJsonSchemaDocument(schema)

  return Schema.decodeUnknownSync(Schema.JsonObject)({
    ...root,
    ...(Object.keys(definitions).length ? { $defs: definitions } : {})
  })
}

/**
 * Convert Effect schemas to draft 2020-12 contracts before signing a release.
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
  job,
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

const id = Schema.String.check(Schema.isUUID())

/**
 * The run ID stays fixed across retries. A generation identifies one lease.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Assignment = Schema.Struct({
  owner: id,
  tool: Schema.optionalKey(Schema.Struct({ client: id, tool: Schema.String, write: Schema.Boolean })),
  telegram: Schema.optionalKey(Schema.Struct({ link: id, photo: Schema.optionalKey(Schema.Literal(true)) })),
  id,
  generation: version,
  job,
  version,
  input: Schema.Json,
  deadline: Schema.Int,
  traceId: Schema.NullOr(Schema.String),
  parentSpanId: Schema.NullOr(Schema.String)
})

/**
 * One worker advertises its free slots. The availability cursor never authorizes a run.
 * @stability unstable
 * @category schemas
 * @since 0.1.0
 */
export const Availability = Schema.Struct({
  capacity: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 32 })),
  observed: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))
})

/**
 * A wake with no assignments asks the coordinator to check again.
 * @stability unstable
 * @category schemas
 * @since 0.1.0
 */
export const Batch = Schema.Struct({
  generation: Availability.fields.observed,
  assignments: Schema.Array(Assignment).check(Schema.isMaxLength(8))
})

const lease = { id, generation: version }

/**
 * Every request is authenticated using the installed backend credential.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Command = Schema.Struct({
  installation: id,
  application: Schema.String,
  release: Schema.String,
  worker: id,
  operation: Schema.Union([
    Schema.TaggedStruct("Claim", { availability: Schema.optionalKey(Availability) }),
    Schema.TaggedStruct("Renew", lease),
    Schema.TaggedStruct("Service", {
      ...lease,
      capability: Schema.Literals([
        "notifications.send",
        "events.publish",
        "telegram.commands",
        "intelligence.use",
        "storage.objects.read",
        "storage.objects.write",
        "storage.objects.reserve",
        "storage.objects.publish",
        "storage.objects.delete"
      ]),
      resource: Schema.String,
      payload: Schema.Json
    }),
    Schema.TaggedStruct("Complete", { ...lease, output: Schema.Json }),
    Schema.TaggedStruct("Fail", { ...lease, retry: Schema.Boolean })
  ])
})

/**
 * Safe run view for an authenticated installation.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Result = Schema.Struct({
  id,
  job,
  version,
  status: Schema.String,
  progress: Schema.Int,
  output: Schema.Json,
  failure: Schema.NullOr(Schema.String)
})
