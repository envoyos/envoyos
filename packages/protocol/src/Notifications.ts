/**
 * Browser-safe alert, destination and routing contracts.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Interaction } from "@envoyos/sdk/Telegram"
import { DateTime, Option, Schema } from "effect"

const text = (limit: number) => Schema.NonEmptyString.check(Schema.isMaxLength(limit), Schema.isTrimmed())

const key = Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9_.:-]{1,128}$/))

const minute = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 1439 }))

/**
 * A notification carries a registered resource and action, never an arbitrary URL.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const notification = Schema.Struct({
  app: key,
  platform: Schema.optionalKey(Schema.Literal(true)),
  category: key,
  urgency: Schema.Literals(["normal", "high", "urgent"]),
  title: text(160),
  summary: text(1024),
  dedupe: key,
  group: Schema.optionalKey(key),
  interaction: Schema.optionalKey(Interaction),
  addressedLink: Schema.optionalKey(Schema.String.check(Schema.isUUID())),
  resource: Schema.optionalKey(Schema.Struct({
    type: Schema.Literals(["run", "approval", "execution"]),
    id: Schema.String.check(Schema.isUUID())
  }))
})

/**
 * Validated content stored with every occurrence.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Notification = typeof notification.Type

/**
 * Supported direct delivery adapters.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const channelKind = Schema.Literals(["email", "telegram", "push", "sms"])

/**
 * A registered delivery method.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type ChannelKind = typeof channelKind.Type

/**
 * Digest times and quiet boundaries use local minutes after midnight.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const rule = Schema.Struct({
  channels: Schema.Array(channelKind).check(Schema.isMaxLength(4)),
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
export type Rule = typeof rule.Type

/**
 * A system or application routing override. Null removes a saved rule.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const preference = Schema.Struct({
  app: Schema.Union([key, Schema.Literal("*")]),
  category: Schema.Union([key, Schema.Literal("*")]),
  rule: Schema.NullOr(rule)
})

/**
 * Transactional email supports a single mailbox per destination.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const mailbox = text(254).check(Schema.isPattern(/^[a-zA-Z0-9._+%-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,63}$/))

/**
 * A browser's subscription includes its public key and shared authentication secret.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const pushDestination = Schema.Struct({
  kind: Schema.Literal("push"),
  device: key,
  endpoint: text(2048).check(
    Schema.isPattern(
      /^https:\/\/(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com)\/[A-Za-z0-9:_/=.%-]+$/
    )
  ),
  keys: Schema.Struct({
    p256dh: Schema.String.check(Schema.isPattern(/^[A-Za-z0-9_-]{87}$/)),
    auth: Schema.String.check(Schema.isPattern(/^[A-Za-z0-9_-]{22}$/))
  })
})

/**
 * Registration data stored only in the encrypted vault.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const destination = Schema.Union([
  Schema.Struct({ kind: Schema.Literal("email"), address: mailbox }),
  Schema.Struct({ kind: Schema.Literal("sms"), phone: Schema.String.check(Schema.isPattern(/^\+[1-9][0-9]{7,14}$/)) }),
  Schema.Struct({
    kind: Schema.Literal("telegram"),
    chat: Schema.String.check(Schema.isPattern(/^-?[1-9][0-9]{0,18}$/))
  }),
  pushDestination
])

/**
 * Input for pairing a verified destination.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const registration = Schema.Struct({
  label: text(80),
  destination: Schema.Union([
    Schema.Struct({ kind: Schema.Literal("email"), address: mailbox }),
    Schema.Struct({
      kind: Schema.Literal("sms"),
      phone: Schema.String.check(Schema.isPattern(/^\+[1-9][0-9]{7,14}$/))
    }),
    pushDestination
  ])
})

/**
 * One-use pairing and invitation challenges.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const verificationCode = Schema.String.check(Schema.isPattern(/^[0-9]{8}$/))
