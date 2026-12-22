/**
 * Wire contracts for connection setup, permissions and operation execution.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Invocation } from "@envoyos/sdk/Connections"
import { BindingId, Uuid } from "@envoyos/sdk/Identifiers"
import { ScheduleRule } from "@envoyos/sdk/Jobs"
import { Schema } from "effect"

import { mailbox } from "./Notifications.ts"

export { Requirement, Setup } from "@envoyos/sdk/Connections"

const id = Uuid

const label = Schema.NonEmptyString.check(Schema.isMaxLength(128), Schema.isPattern(/\S/))

const name = Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,159}$/))

const text = Schema.NonEmptyString.check(Schema.isMaxLength(2048))

const positive = Schema.Int.check(Schema.isGreaterThan(0))

/**
 * Deployment boundaries are independent even when they share a database.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const environment = Schema.Literals(["development", "staging", "production"])

/**
 * Account creation and reconnection always require explicit owner participation.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const oauthProvider = Schema.Literals(["google", "github", "vercel", "resend", "cloudflare", "posthog"])

/**
 * Trusted browser destinations for provider consent.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const consentOrigins = {
  google: "https://accounts.google.com",
  github: "https://github.com",
  vercel: "https://vercel.com",
  cloudflare: "https://dash.cloudflare.com",
  resend: "https://api.resend.com",
  posthog: "https://oauth.posthog.com"
}

/**
 * Input for starting provider consent for a labelled account and its operations.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const authorize = Schema.Struct({
  provider: Schema.optionalKey(oauthProvider),
  label,
  operations: Schema.Array(name).check(Schema.isMaxLength(250)),
  reconnect: Schema.optionalKey(id)
})

/**
 * Personal API keys go directly to the trusted account adapter.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const tokenProvider = Schema.Literals(["github", "cloudflare", "vercel", "anthropic", "resend"])

const keyFields = {
  label,
  key: Schema.Redacted(text),
  reconnect: Schema.optionalKey(id)
}

/**
 * Token connections resolve the service host on the server.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const tokenConnection = Schema.Struct({ ...keyFields, provider: tokenProvider })

/**
 * PostHog supports approved regional and private instances.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const posthog = Schema.Struct({ ...keyFields, origin: text })

/**
 * Display labels never participate in routing.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const rename = Schema.Struct({ label, description: Schema.String.check(Schema.isMaxLength(500)) })

const fieldNames = Schema.Array(name).check(Schema.isMaxLength(100))

/**
 * A binding limits top-level fields, exact recipients and dispatches per UTC day.
 * Omitted fields permit all validated values. Empty field lists permit none.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const bindingPolicy = Schema.Struct({
  inputFields: Schema.optionalKey(fieldNames),
  outputFields: Schema.optionalKey(fieldNames),
  destinations: Schema.optionalKey(Schema.Array(mailbox).check(Schema.isMinLength(1), Schema.isMaxLength(100))),
  dailyCalls: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 2147483647 }))),
  expiresAt: Schema.optionalKey(positive)
})

/**
 * Replacing an existing slot requires its last observed revision.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const bind = Schema.Struct({
  app: name,
  environment,
  slot: name,
  setup: Schema.optionalKey(id),
  connection: id,
  kind: name,
  target: text,
  operations: Schema.Array(name).check(Schema.isMinLength(1), Schema.isMaxLength(250)),
  policy: Schema.optionalKey(bindingPolicy),
  revision: Schema.optionalKey(positive)
})

/**
 * One page of the targets an account can reach for a target kind. Omit `cursor` for the first page.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const targetPage = Schema.Struct({ kind: name, cursor: Schema.optionalKey(Schema.String) })

/**
 * Start an app's account setup for one slot, or read the state of a setup ticket the app sent the owner.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const setupRequest = Schema.Struct({
  app: id,
  request: Schema.Union([Schema.Struct({ setup: name }), Schema.Struct({ status: id })])
})

/**
 * A stable request key pins one invocation, including an approval resume.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const invocation = Invocation

/**
 * Scheduled reads have their own cursor and encrypted input.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const schedule = Schema.Struct({
  binding: BindingId,
  revision: positive,
  operation: name,
  input: Schema.Record(Schema.String, Schema.Json).annotate({
    description: "Open by design: operation input, checked against the operation's input schema."
  }),
  interval: Schema.Int.check(Schema.isBetween({ minimum: 60000, maximum: 2147483647 }))
})

/**
 * Review the exact pending input before authorizing one attempt.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const decision = Schema.Struct({
  digest: Schema.NonEmptyString,
  action: Schema.Literals(["approve", "reject", "confirmed", "absent"])
})

const trigger = Schema.Union([
  ScheduleRule,
  Schema.Struct({ kind: Schema.Literal("manual") }),
  Schema.Struct({
    kind: Schema.Literal("event"),
    app: name,
    event: Schema.Literals(["webhook.received", "sync.updated", "storage.upload.completed"])
  })
])

/**
 * Owner-approved replay of recent tool calls in the given order.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const saveFlow = Schema.Struct({
  id,
  name: label,
  receipts: Schema.Array(id).check(Schema.isMinLength(1), Schema.isMaxLength(20)),
  trigger,
  background: Schema.Literal(true),
  onFailure: Schema.Literals(["pause", "continue"])
})

/**
 * Each manual run has its own stable request ID.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const controlFlow = Schema.Struct({ id, key: id, action: Schema.Literals(["run", "pause", "enable", "delete"]) })

/**
 * Automation history contains references only.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const flowHistory = Schema.Array(Schema.Struct({
  id,
  name: label,
  enabled: Schema.Boolean,
  trigger,
  onFailure: Schema.String,
  nextAt: Schema.NullOr(Schema.Number),
  steps: Schema.Array(Schema.Struct({ app: name, operation: name, target: Schema.String, account: Schema.String })),
  runs: Schema.Array(
    Schema.Struct({
      id,
      status: Schema.String,
      updated: Schema.Number,
      receipts: Schema.Array(id),
      reason: Schema.NullOr(Schema.String)
    })
  )
}))

const toolName = Schema.String.check(Schema.isPattern(/^[A-Za-z][A-Za-z0-9_-]{0,39}$/))
const source = Schema.Struct({ name: toolName, from: name, operation: name })

/**
 * A signed tool-only release carries a bounded source snapshot and explicit mappings.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const toolRelease = Schema.Struct({
  profile: Schema.Literal("tools"),
  id: toolName,
  version: positive,
  format: Schema.Literals(["openapi", "graphql", "mcp"]),
  host: text,
  document: Schema.JsonObject,
  tools: Schema.Array(source).check(Schema.isMinLength(1), Schema.isMaxLength(32))
})

/**
 * The reviewed schema, host and permissions are locked at activation.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const toolPackage = Schema.Struct({
  id,
  slug: toolName,
  version: positive,
  publisher: Schema.String,
  digest: Schema.String,
  format: Schema.String,
  host: text,
  state: Schema.Literals(["draft", "active", "retired"]),
  tools: Schema.Array(
    Schema.Struct({
      ...source.fields,
      schema: Schema.String,
      risk: name,
      scopes: Schema.Array(Schema.String),
      target: Schema.String
    })
  )
})

/**
 * Publisher signature over the exact descriptor bytes.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const signedTools = Schema.Struct({
  descriptor: Schema.String.check(Schema.isMaxLength(65536)),
  publicKey: Schema.String.check(Schema.isMinLength(59), Schema.isMaxLength(59)),
  signature: Schema.String.check(Schema.isMinLength(86), Schema.isMaxLength(86))
})

/**
 * Only a fresh owner can approve or withdraw a release.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const publishTools = Schema.Struct({ id, digest: name, action: Schema.Literals(["activate", "retire"]) })
