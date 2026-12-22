/**
 * Resend sender domains and transactional email.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { Mailbox } from "@envoyos/protocol/Notifications"
import { Uuid } from "@envoyos/sdk/Identifiers"
import { Effect, Redacted, Schema } from "effect"

import { type Credential, empty, type Operation, operation, ProviderError } from "../Contract.ts"
import { send } from "../Transport.ts"

/**
 * Resend accepts API keys only on this origin.
 *
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const origin = "https://api.resend.com"

/**
 * The subject is a hash of the key, so a reconnect with a new key rotates it on the same connection.
 *
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const identity = "credential"

/**
 * Each binding selects one sending domain.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const kinds = ["domain"] as const

const id = Uuid

const hostname = Schema.String.check(
  Schema.isMaxLength(253),
  Schema.isPattern(/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i)
)

const domain = Schema.Struct({ id, name: hostname, status: Schema.NonEmptyString })

const page = Schema.Struct({ data: Schema.Array(domain), has_more: Schema.Boolean })

/**
 * The domain ID selects the DNS record. The name fixes the email sender suffix.
 *
 * @stability unstable
 * @category guards
 * @since 0.0.1
 */
export function validTarget(target: string) {
  const parts = target.split("~")

  return parts.length === 2 && Schema.is(id)(parts[0]) && Schema.is(hostname)(parts[1])
}

const domains = Effect.fnUntraced(function*(credential: Credential, limit: number, after?: string) {
  const response = yield* send("resend", credential, origin, { path: "/domains", query: { limit, after } })

  return yield* Schema.decodeUnknownEffect(page)(response).pipe(
    Effect.mapError(() => new ProviderError({ reason: "Rejected" }))
  )
})

/**
 * Authenticate with a domain list. Reconnecting with a replacement key rotates it on the same connection.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const identify = Effect.fn("Resend.identify")(function*(credential: Credential) {
  yield* domains(credential, 1)

  const subject = sha256Base64Url(Redacted.value(credential.token))

  return { subject, label: "Resend " + subject.slice(0, 8) }
})

/**
 * List one page of domains, including those that still need verification.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const discover = Effect.fn("Resend.discover")(function*(credential: Credential, kind: string, cursor?: string) {
  if (kind !== "domain" || cursor !== undefined && !Schema.is(id)(cursor)) {
    return yield* new ProviderError({ reason: "Invalid" })
  }

  const result = yield* domains(credential, 100, cursor)
  const next = result.has_more ? result.data.at(-1)?.id : null

  if (next === undefined || next === cursor) return yield* new ProviderError({ reason: "Rejected" })

  const targets = result.data.map(({ id, name }) => ({ id: id + "~" + name, kind, label: name }))

  return { targets, next }
})

const sender = Schema.String.check(
  Schema.isMaxLength(64),
  Schema.isPattern(/^[a-zA-Z0-9_+%-]+(?:\.[a-zA-Z0-9_+%-]+)*$/)
)

const envelope = Schema.Struct({
  sender,
  to: Mailbox,
  subject: Schema.NonEmptyString.check(Schema.isMaxLength(255), Schema.isPattern(/^[^\r\n]+$/)),
  text: Schema.NonEmptyString.check(Schema.isMaxLength(100000))
})

const base = { provider: "resend", target: "domain", host: origin, scopes: ["full_access"] } as const

/**
 * A domain binding never grants access to other domains or a workspace-wide outbox.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const operations: ReadonlyArray<Operation> = [
  operation({
    ...base,
    name: "resend.domains.get",
    description: "Read verification status and DNS records for this domain.",
    risk: "read",
    input: empty,
    output: domain,
    request: (target) => ({ path: "/domains/" + target.split("~")[0] })
  }),

  operation({
    ...base,
    name: "resend.domains.verify",
    description: "Start DNS verification for this domain.",
    risk: "write",
    input: empty,
    output: Schema.Struct({ id }),
    request: (target) => ({ method: "POST", path: "/domains/" + target.split("~")[0] + "/verify" })
  }),

  operation({
    ...base,
    name: "resend.emails.send",
    description: "Send plain text to one recipient. Supply only the local part of the sender address.",
    risk: "publish",
    input: envelope,
    output: Schema.Struct({ id }),
    request: (target, { sender, to, subject, text }) => ({
      method: "POST",
      path: "/emails",
      body: { from: sender + "@" + target.split("~")[1], to: [to], subject, text }
    })
  })
]
