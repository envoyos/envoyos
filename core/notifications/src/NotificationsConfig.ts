/**
 * Notification channel settings, read once when the layer builds.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Config, Context, Effect, Layer, Option, Redacted } from "effect"

// A channel whose settings are missing or invalid stays unconfigured, so each send to it fails and logs instead of
// stopping the process.
const channel = <A, E, R>(settings: Effect.Effect<A, E, R>) =>
  settings.pipe(Effect.option, Effect.map(Option.getOrUndefined))

const email = Effect.gen(function*() {
  const provider = yield* Config.Literals(["off", "resend", "postmark", "smtp", "ses"], "EMAIL_PROVIDER").pipe(
    Config.withDefault("resend")
  )
  if (provider === "off") return { provider } as const

  const from = yield* Config.NonEmptyString("EMAIL_FROM")

  if (provider === "smtp" || provider === "ses") {
    const host = provider === "ses"
      ? "email-smtp." + (yield* Config.NonEmptyString("SES_REGION")) + ".amazonaws.com"
      : yield* Config.NonEmptyString("SMTP_HOST")
    const port = yield* Config.Port("SMTP_PORT").pipe(Config.withDefault(587))
    const user = yield* Config.NonEmptyString("SMTP_USER")
    const password = yield* Config.Redacted("SMTP_PASSWORD")

    return { provider: "smtp", from, host, port, user, password } as const
  }

  if (provider === "postmark") return { provider, from, token: yield* Config.Redacted("POSTMARK_TOKEN") } as const

  return { provider, from, token: yield* Config.Redacted("RESEND_API_KEY") } as const
})

const sms = Effect.gen(function*() {
  const provider = yield* Config.Literals(["twilio", "sns"], "SMS_PROVIDER")
  if (provider === "sns") return { provider, region: yield* Config.NonEmptyString("SNS_REGION") } as const

  return {
    provider,
    account: yield* Config.NonEmptyString("TWILIO_SID"),
    token: yield* Config.Redacted("TWILIO_TOKEN"),
    from: yield* Config.NonEmptyString("TWILIO_FROM")
  } as const
})

const push = Effect.gen(function*() {
  return {
    subject: yield* Config.NonEmptyString("VAPID_SUBJECT"),
    publicKey: yield* Config.NonEmptyString("VAPID_PUBLIC_KEY"),
    privateKey: yield* Config.Redacted("VAPID_PRIVATE_KEY")
  }
})

/**
 * The bot id in `TELEGRAM_BOT_TOKEN`, or empty without a token. A new token for the same bot keeps linked chats.
 * Queries read it inside transactions, so it is a `Config` and not a field of `NotificationsConfig`.
 *
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const telegramBot = Config.option(Config.Redacted("TELEGRAM_BOT_TOKEN")).pipe(
  Config.map(Option.match({ onNone: () => "", onSome: (token) => Redacted.value(token).split(":")[0] }))
)

/**
 * Notification settings:
 * - `origin` is the API origin that links in messages point to, from `OS_DOMAIN` (or `DOMAIN`) and `HTTPS_PORT`.
 * - `email` is `EMAIL_PROVIDER` with its sender `EMAIL_FROM` and credentials. SES sends through its SMTP endpoint.
 * - `sms` is `SMS_PROVIDER` with its Twilio or SNS settings.
 * - `push` holds the `VAPID_*` keys that sign Web Push requests.
 *
 * A channel is undefined when its settings are missing or invalid, and every send to it fails.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class NotificationsConfig extends Context.Service<NotificationsConfig, {
  readonly origin: string
  readonly email: Effect.Success<typeof email> | undefined
  readonly sms: Effect.Success<typeof sms> | undefined
  readonly push: {
    readonly subject: string
    readonly publicKey: string
    readonly privateKey: Redacted.Redacted<string>
  } | undefined
}>()("@envoyos/notifications/NotificationsConfig") {
  static readonly layer = Layer.effect(
    NotificationsConfig,
    Effect.gen(function*() {
      const domain = yield* Config.String("OS_DOMAIN").pipe(
        Config.orElse(() => Config.String("DOMAIN")),
        Config.withDefault("os.localhost")
      )
      const port = yield* Config.Port("HTTPS_PORT").pipe(Config.withDefault(443))

      return {
        origin: "https://api." + domain + (port === 443 ? "" : ":" + port),
        email: yield* channel(email),
        sms: yield* channel(sms),
        push: yield* channel(push)
      }
    })
  )
}
