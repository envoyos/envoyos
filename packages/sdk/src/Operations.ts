/**
 * Operations an application provides to other principals, the operations, events, search kinds and references it uses
 * from other applications, and the contract identity that keeps a published operation version fixed.
 *
 * A provided operation is the public face of one job. Its job's input and output schemas are the contract.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Schema } from "effect"
import { Digest } from "effect/crypto"

import { canonical } from "./Canonical.ts"
import { capability } from "./Capability.ts"
import { Publication } from "./Events.ts"
import { applicationId, displayName, operationName, OperationVersion, RunId, Uuid } from "./Identifiers.ts"
import { type Declaration, make as job, withoutAnnotations } from "./Jobs.ts"
import { resourceName } from "./Resource.ts"

type Job = typeof Declaration.Type

const version = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 2147483647 }))

const distinct = <A>(key: (item: A) => string, message: string) =>
  Schema.makeFilter((items: ReadonlyArray<A>) => {
    const keys = items.map(key)
    const index = keys.findIndex((item, at) => keys.indexOf(item) !== at)

    return index < 0 || { path: [index], issue: message + ": " + keys[index] }
  })

/**
 * Formats one version of a named operation or event as `<name>@<version>`.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const versioned = (item: { readonly name: string; readonly version: number }) => item.name + "@" + item.version

/**
 * Who may call a provided operation: other apps, the owner's MCP clients, agents, automation steps or Home.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Audience = Schema.Literals(["apps", "mcp", "agents", "automations", "home"])

/**
 * A decoded audience.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Audience = typeof Audience.Type

/**
 * A provided operation. `job` names an on-demand entry in `jobs`, whose input and output are the contract. A
 * published `(name, version)` never changes shape: publish a new version and mark the old one `deprecated`.
 * `approval: "always"` asks the owner on every call, whatever the caller's link allows.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Provided = Schema.Struct({
  name: operationName,
  version,
  job: capability,
  title: displayName,
  description: Schema.NonEmptyString.check(Schema.isMaxLength(512)),
  risk: Schema.Literals(["read", "write"]),
  approval: Schema.optionalKey(Schema.Literal("always")),
  audiences: Schema.Array(Audience).check(Schema.isMinLength(1), Schema.isUnique()),
  resource: Schema.optionalKey(resourceName),
  deprecated: Schema.optionalKey(Schema.Struct({
    message: Schema.NonEmptyString.check(Schema.isMaxLength(256)),
    replacement: Schema.optionalKey(OperationVersion)
  }))
})

/**
 * A decoded provided operation.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Provided = typeof Provided.Type

/**
 * Every operation an application provides. Several versions of one name may be provided at once.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Provides = Schema.Array(Provided).check(
  Schema.isMaxLength(64),
  distinct(versioned, "Provide each operation version once")
)

/**
 * What one application uses from one provider, identified by its manifest id. The owner grants each section in the
 * install review, and each needs its own capability: `apps.call` for operations, `events.subscribe` for events,
 * `search.query` for search, `references.resolve` for references and `storage.objects.write` for files. Each event
 * subscription names the caller's own job, which receives an `EventDelivery`. `files` asks to receive files the
 * provider hands over with `storage.objects.handoff`. It is the only use that lets files move between two apps, and
 * only from the provider to this app.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Use = Schema.Struct({
  app: applicationId,
  purpose: Schema.NonEmptyString.check(Schema.isMaxLength(256)),
  required: Schema.Boolean,
  operations: Schema.optionalKey(
    Schema.Array(OperationVersion).check(
      Schema.isMinLength(1),
      Schema.isMaxLength(32),
      distinct(versioned, "Use each operation version once")
    )
  ),
  events: Schema.optionalKey(
    Schema.Array(Schema.Struct({ topic: Publication.fields.name, version, job: capability })).check(
      Schema.isMinLength(1),
      Schema.isMaxLength(32),
      distinct((item) => item.topic + "@" + item.version, "Subscribe to each event version once")
    )
  ),
  search: Schema.optionalKey(Schema.Array(resourceName).check(Schema.isMinLength(1), Schema.isMaxLength(32))),
  references: Schema.optionalKey(Schema.Literal(true)),
  files: Schema.optionalKey(Schema.Literal(true))
}).check(
  Schema.makeFilter((use) =>
    !!(use.operations || use.events || use.search || use.references || use.files) ||
    "Declare what the app uses from " + use.app
  )
)

/**
 * A decoded use of one provider.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Use = typeof Use.Type

/**
 * Every provider an application uses, one entry per provider.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Uses = Schema.Array(Use).check(
  Schema.isMaxLength(16),
  distinct((use: Use) => use.app, "Declare each provider once")
)

/**
 * The input of a subscribing job for one event another application published. `event` is the event's UUID, `app` is
 * the provider's manifest id and `occurred` is in Unix milliseconds. `resource.revision` is the revision the provider
 * published, unchanged, so compare it with the record you reload. Deliveries can arrive in any order and more than
 * once, so deduplicate by `event`.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const EventDelivery = Schema.Struct({
  event: Uuid,
  app: applicationId,
  topic: Publication.fields.name,
  version,
  resource: Schema.Struct({
    kind: resourceName,
    id: Publication.fields.id,
    revision: Publication.fields.revision
  }),
  fields: Publication.fields.fields,
  occurred: Schema.Int
})

/**
 * A decoded event delivery.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type EventDelivery = typeof EventDelivery.Type

/**
 * A catch-up read of the events an application subscribed to, oldest first. Each entry of `topics` names one granted
 * subscription by the provider's manifest id, the topic and the version. `after` is the `next` cursor of an earlier
 * page. `limit` defaults to 50 and is at most 100.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const EventQuery = Schema.Struct({
  topics: Schema.Array(Schema.Struct({ app: applicationId, topic: Publication.fields.name, version })).check(
    Schema.isMinLength(1),
    Schema.isMaxLength(32),
    distinct((item) => item.app + " " + item.topic + "@" + item.version, "Name each subscription once")
  ),
  after: Schema.optionalKey(Schema.String.check(Schema.isPattern(/^[A-Za-z0-9_-]{1,128}$/))),
  limit: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 100 })))
})

/**
 * One page of granted events, oldest first. `next` is the cursor to read on from, even when the page is empty, and is
 * `null` only before the first event. `more` is true when more events were already waiting.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const EventPage = Schema.Struct({
  items: Schema.Array(EventDelivery),
  next: Schema.NullOr(Schema.String),
  more: Schema.Boolean
})

/**
 * The highest version of `name` provided to `audience` that is not deprecated. This is the version MCP lists and Home
 * runs.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const current = (
  provides: ReadonlyArray<Provided> | undefined,
  name: string,
  audience: Audience
): Provided | undefined =>
  (provides ?? [])
    .filter((item) => item.name === name && item.audiences.includes(audience) && !item.deprecated)
    .reduce<Provided | undefined>((best, item) => (best && best.version > item.version ? best : item), undefined)

/**
 * The resource of an `apps.call` request: the provider's manifest id, the operation name and its version, as
 * `<provider>/<name>@<version>`.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const CallTarget = Schema.String.check(
  // Nine digits keep every version inside the int32 range Core stores.
  Schema.isPattern(/^[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?\/[a-z][a-z0-9_]{0,47}@[1-9][0-9]{0,8}$/)
)

/**
 * Splits a decoded {@link CallTarget} into the provider's manifest id, the operation name and its version.
 * @stability unstable
 * @category destructors
 * @since 0.0.1
 */
export const parseCallTarget = (target: typeof CallTarget.Type) => {
  const slash = target.indexOf("/")
  const at = target.lastIndexOf("@")

  return { provider: target.slice(0, slash), name: target.slice(slash + 1, at), version: Number(target.slice(at + 1)) }
}

/**
 * Formats the `apps.call` resource for one version of a provider's operation.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const callTarget = (provider: string, operation: typeof OperationVersion.Type): string =>
  provider + "/" + versioned(operation)

/**
 * The payload of an `apps.call` request. `call` submits the provider's operation once per `key` and waits up to
 * `waitMs` milliseconds, 25 seconds at most and by default, for it to end. `inspect` reads a run this app started
 * and `cancel` stops it. Core prefixes the key with the calling installation, so two apps never share a run. `contract`
 * is the `contractDigest` the caller was built against; Core answers `Conflict` without submitting when the provider's
 * current contract for that version differs.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AppCall = Schema.Union([
  Schema.Struct({
    action: Schema.Literal("call"),
    key: Schema.String.check(Schema.isPattern(/^[A-Za-z0-9._:-]{1,119}$/)),
    input: Schema.JsonObject,
    waitMs: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 25000 }))),
    contract: Schema.optionalKey(Schema.String.check(Schema.isPattern(/^[a-f0-9]{64}$/)))
  }),
  Schema.Struct({ action: Schema.Literals(["inspect", "cancel"]), run: RunId })
])

/**
 * A decoded `apps.call` payload.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type AppCall = typeof AppCall.Type

/**
 * Where a called operation stands. `waiting_approval` waits for the owner, and `running` covers every queued, retrying
 * or executing state.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AppCallStatus = Schema.Literals(["running", "waiting_approval", "succeeded", "failed", "cancelled"])

/**
 * The answer to an `apps.call` request. `output` is present only once the run succeeded and Core confirmed the grant
 * still stands, and it matches the operation's output schema. A refused call answers a `ServiceError` reason instead:
 * `Denied` without a grant, `Missing` for an unknown provider, operation or run, `Conflict` for a changed version or
 * a reused key, `Limited` while the provider is busy and `Unavailable` otherwise.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AppCallReply = Schema.Struct({
  run: RunId,
  status: AppCallStatus,
  output: Schema.optionalKey(Schema.JsonObject)
})

/**
 * A decoded `apps.call` answer.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type AppCallReply = typeof AppCallReply.Type

/**
 * The tag the contract digest hashes first. A change to what the digest covers changes the tag, never the meaning of
 * this one.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const contractTag = "envoyos:contract:1:"

/**
 * The text `contractDigest` hashes: `contractTag`, then the canonical JSON of
 * `[input, output, risk, approval]`. The job schemas lose their annotations first, so a title, description or
 * example edit keeps the contract, and `approval` is `null` unless the operation asks the owner every time.
 * @stability unstable
 * @category encoding
 * @since 0.0.1
 */
export const contractText = (
  job: Pick<Job, "input" | "output">,
  operation: Pick<Provided, "risk" | "approval">
): string =>
  contractTag + canonical([
    withoutAnnotations(job.input),
    withoutAnnotations(job.output),
    operation.risk,
    operation.approval ?? null
  ])

/**
 * The lowercase hex SHA-256 of `contractText`. A grant pins this digest, and Core refuses a provider update that
 * changes it for a `(name, version)` it already published.
 * @stability unstable
 * @category encoding
 * @since 0.0.1
 */
export const contractDigest = Effect.fnUntraced(function*(
  job: Pick<Job, "input" | "output">,
  operation: Pick<Provided, "risk" | "approval">
) {
  const digest = yield* Digest.Digest

  return yield* digest.digestHex(Digest.sha256, new TextEncoder().encode(contractText(job, operation)))
})

/**
 * Declares a provided operation and the job behind it from one pair of Effect schemas, so the contract and the job
 * cannot drift. Throws when either declaration is invalid. Add `job` to `jobs` and `provided` to `provides`.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function make(
  config: Omit<Provided, "job"> & {
    readonly input: Schema.Top
    readonly output: Schema.Top
    readonly job: Omit<Job, "input" | "output" | "intervalMinutes" | "recurring">
  }
) {
  const { input, output, job: declaration, ...operation } = config
  const definition = job({ ...declaration, input, output })

  return { job: definition, provided: Schema.decodeUnknownSync(Provided)({ ...operation, job: definition.name }) }
}
