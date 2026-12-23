/**
 * Browser-safe alert, destination and routing contracts.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Key, Uuid } from "@envoyos/sdk/Identifiers"
import { Interaction } from "@envoyos/sdk/Telegram"
import { DateTime, Option, Schema } from "effect"

const text = (limit: number) => Schema.NonEmptyString.check(Schema.isMaxLength(limit), Schema.isTrimmed())

const key = Key

const minute = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 1439 }))

/**
 * A notification carries a registered resource and action, never an arbitrary URL.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Notification = Schema.Struct({
  app: key,
  platform: Schema.optionalKey(Schema.Literal(true)),
  category: key,
  urgency: Schema.Literals(["normal", "high", "urgent"]),
  title: text(160),
  summary: text(1024),
  dedupe: key,
  group: Schema.optionalKey(key),
  interaction: Schema.optionalKey(Interaction),
  addressedLink: Schema.optionalKey(Uuid),
  resource: Schema.optionalKey(Schema.Struct({
    type: Schema.Literals(["run", "approval", "execution"]),
    id: Uuid
  }))
})

/**
 * Validated content stored with every occurrence.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Notification = typeof Notification.Type

/**
 * Supported direct delivery adapters. `@envoyos/sdk/Notifications` declares the same kinds for apps. This module keeps
 * its own copy, because importing the SDK's service module would add it to Home's sign-in bundle.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ChannelKind = Schema.Literals(["email", "telegram", "push", "sms"])

/**
 * A registered delivery method.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type ChannelKind = typeof ChannelKind.Type

/**
 * Digest times and quiet boundaries use local minutes after midnight.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Rule = Schema.Struct({
  channels: Schema.Array(ChannelKind).check(Schema.isMaxLength(4)),
  timezone: text(100).check(Schema.makeFilter((zone) => Option.isSome(DateTime.zoneMakeNamed(zone)))),
  urgentBypass: Schema.Boolean,
  dailyLimit: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 10000 }))),
  quiet: Schema.optionalKey(
    Schema.Struct({ start: minute, end: minute }).check(Schema.makeFilter(({ start, end }) => start !== end))
  ),
  digest: Schema.optionalKey(
    Schema.Struct({
      minute,
      weekday: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 6 })))
    })
  )
})

/**
 * A complete policy for one routing scope.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Rule = typeof Rule.Type

/**
 * A system or application routing override. Null removes a saved rule.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Preference = Schema.Struct({
  app: Schema.Union([key, Schema.Literal("*")]),
  category: Schema.Union([key, Schema.Literal("*")]),
  rule: Schema.NullOr(Rule)
})

/**
 * Transactional email supports a single mailbox per destination.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Mailbox = text(254).check(Schema.isPattern(/^[a-zA-Z0-9._+%-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,63}$/))

/**
 * A browser's subscription includes its public key and shared authentication secret. The endpoint must belong to a
 * browser push service: Chrome's FCM, Firefox's Mozilla service, Safari's Apple service or Edge's WNS on Windows. The
 * host allowlist keeps Core from posting to arbitrary URLs.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const PushDestination = Schema.Struct({
  kind: Schema.Literal("push"),
  device: key,
  endpoint: text(2048).check(
    Schema.isPattern(
      /^https:\/\/(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)\/[A-Za-z0-9:_/=.%-]+(\?[A-Za-z0-9:_/=.%&+-]*)?$/
    )
  ),
  keys: Schema.Struct({
    p256dh: Schema.String.check(Schema.isPattern(/^[A-Za-z0-9_-]{87}$/)),
    auth: Schema.String.check(Schema.isPattern(/^[A-Za-z0-9_-]{22}$/))
  })
})

/**
 * A browser's request to move its push channel to the subscription its push service issued in place of the old one.
 * `previous` proves possession: only the browser and Core know the old subscription's `auth` secret, so a renewal
 * needs no session. `device` and the request's origin select the channel.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const PushRenewal = Schema.Struct({
  device: PushDestination.fields.device,
  previous: Schema.Struct({
    endpoint: PushDestination.fields.endpoint,
    auth: PushDestination.fields.keys.fields.auth
  }),
  subscription: Schema.Struct({
    endpoint: PushDestination.fields.endpoint,
    keys: PushDestination.fields.keys
  })
})

/**
 * What Core sends a browser in one web push, version 1. The payload is encrypted to the device, so the push service
 * never reads it. `title` names the alert when the push carries one alert, or the workspace when it summarizes several.
 * `link` opens on click. `urgency` is the most urgent alert in the push. A service worker must ignore fields it does
 * not know, so a later version can add them.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const PushMessage = Schema.Struct({
  v: Schema.Literal(1),
  title: text(160),
  text: text(1024),
  link: Schema.optionalKey(Schema.String),
  urgency: Notification.fields.urgency
})

/**
 * One decoded web push payload.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type PushMessage = typeof PushMessage.Type

/**
 * Registration data stored only in the encrypted vault.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Destination = Schema.Union([
  Schema.Struct({ kind: Schema.Literal("email"), address: Mailbox }),
  Schema.Struct({ kind: Schema.Literal("sms"), phone: Schema.String.check(Schema.isPattern(/^\+[1-9][0-9]{7,14}$/)) }),
  Schema.Struct({
    kind: Schema.Literal("telegram"),
    chat: Schema.String.check(Schema.isPattern(/^-?[1-9][0-9]{0,18}$/))
  }),
  PushDestination
])

/**
 * Input for pairing a verified destination.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const DestinationRegistration = Schema.Struct({
  label: text(80),
  destination: Schema.Union([
    Schema.Struct({ kind: Schema.Literal("email"), address: Mailbox }),
    Schema.Struct({
      kind: Schema.Literal("sms"),
      phone: Schema.String.check(Schema.isPattern(/^\+[1-9][0-9]{7,14}$/))
    }),
    PushDestination
  ])
})

/**
 * One-use pairing and invitation challenges.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const VerificationCode = Schema.String.check(Schema.isPattern(/^[0-9]{8}$/))
