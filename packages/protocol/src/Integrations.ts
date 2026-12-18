/**
 * Wire contracts for connection setup, permissions and operation execution.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

export { Requirement, Setup } from "@envoyos/sdk/Connections"
import { mailbox } from "./Notifications.ts"

const id = Schema.String.check(Schema.isUUID())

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

/** @internal */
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
 * A stable request key pins one invocation, including an approval resume.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const invocation = Schema.Struct({
  binding: id,
  revision: positive,
  operation: name,
  input: Schema.Record(Schema.String, Schema.Json),
  key: name,
  cursor: Schema.optionalKey(text)
})

/**
 * Scheduled reads have their own cursor and encrypted input.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const schedule = Schema.Struct({
  binding: id,
  revision: positive,
  operation: name,
  input: Schema.Record(Schema.String, Schema.Json),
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
