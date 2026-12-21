/**
 * Provider-independent channel delivery with signed Web Push requests and sanitized outcomes.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { PublishCommand, SNSClient } from "@aws-sdk/client-sns"
import { outside } from "@envoyos/database/Isolation"
import type { destination } from "@envoyos/protocol/Notifications"
import { sendMessage } from "@envoyos/telegram/Delivery"
import { type Cause, Config, Effect, Redacted, Schema } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"
import { generateRequestDetails } from "web-push"

import type { transportOutcomes } from "./Schema.ts"

/**
 * A status code is evidence of acceptance, never of human receipt.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Result = { outcome: typeof transportOutcomes[number]; status: number | null }

type Message = { text: string; link?: string; buttons?: ReadonlyArray<{ label: string; token: string }> }

// A provider SDK refused or failed the send. The cause stays in the log, never in an outcome.
class SendError extends Schema.TaggedError<SendError>()("SendError", {
  reason: Schema.Literals(["Email", "Sms", "Push"]),
  cause: Schema.Defect()
}) {}

const prepare = Effect.fnUntraced(function*(target: typeof destination.Type, message: Message, key: string) {
  const text = message.link ? message.text + "\n" + message.link : message.text

  switch (target.kind) {
    case "email": {
      const provider = yield* Config.Literals(["off", "resend", "postmark", "smtp", "ses"], "EMAIL_PROVIDER").pipe(
        Config.withDefault("resend")
      )
      if (provider === "off") return undefined

      const from = yield* Config.NonEmptyString("EMAIL_FROM")

      if (provider === "smtp" || provider === "ses") {
        const host = provider === "ses"
          ? "email-smtp." + (yield* Config.NonEmptyString("SES_REGION")) + ".amazonaws.com"
          : yield* Config.NonEmptyString("SMTP_HOST")
        const port = yield* Config.Port("SMTP_PORT").pipe(Config.withDefault(587))
        const user = yield* Config.NonEmptyString("SMTP_USER")
        const pass = yield* Config.Redacted("SMTP_PASSWORD")
        // Only SMTP and SES use nodemailer, so other installs never load it.
        return Effect.promise(() => import("nodemailer")).pipe(
          Effect.flatMap(({ createTransport }) =>
            Effect.tryPromise({
              try: () =>
                createTransport({
                  host,
                  port,
                  secure: port === 465,
                  requireTLS: true,
                  connectionTimeout: 4000,
                  greetingTimeout: 4000,
                  socketTimeout: 5000,
                  auth: { user, pass: Redacted.value(pass) }
                }).sendMail({ from, to: target.address, subject: "EnvoyOS", text }),
              catch: (cause) => new SendError({ reason: "Email", cause })
            })
          ),
          Effect.asVoid
        )
      }
      if (provider === "postmark") {
        const token = yield* Config.Redacted("POSTMARK_TOKEN")
        return HttpClientRequest.post("https://api.postmarkapp.com/email").pipe(
          HttpClientRequest.setHeader("X-Postmark-Server-Token", Redacted.value(token)),
          HttpClientRequest.bodyJsonUnsafe({ From: from, To: target.address, Subject: "EnvoyOS", TextBody: text })
        )
      }
      const token = yield* Config.Redacted("RESEND_API_KEY")
      return HttpClientRequest.post("https://api.resend.com/emails").pipe(
        HttpClientRequest.bearerToken(token),
        HttpClientRequest.setHeader("idempotency-key", key),
        HttpClientRequest.bodyJsonUnsafe({ from, to: [target.address], subject: "EnvoyOS", text })
      )
    }

    case "sms": {
      const provider = yield* Config.Literals(["twilio", "sns"], "SMS_PROVIDER")
      if (provider === "sns") {
        const region = yield* Config.NonEmptyString("SNS_REGION")
        return Effect.acquireUseRelease(
          Effect.sync(() => new SNSClient({ region, maxAttempts: 1 })),
          (client) =>
            Effect.tryPromise({
              try: (signal) =>
                client.send(new PublishCommand({ PhoneNumber: target.phone, Message: text }), { abortSignal: signal }),
              catch: (cause) => new SendError({ reason: "Sms", cause })
            }),
          (client) => Effect.sync(() => client.destroy())
        ).pipe(Effect.asVoid)
      }
      const account = yield* Config.NonEmptyString("TWILIO_SID")
      const token = yield* Config.Redacted("TWILIO_TOKEN")
      const from = yield* Config.NonEmptyString("TWILIO_FROM")
      return HttpClientRequest.post(
        "https://api.twilio.com/2010-04-01/Accounts/" + encodeURIComponent(account) + "/Messages.json"
      ).pipe(
        HttpClientRequest.basicAuth(account, token),
        HttpClientRequest.bodyUrlParams({ From: from, To: target.phone, Body: text })
      )
    }
    case "telegram":
      return yield* sendMessage(target.chat, text, message.buttons)
    case "push": {
      const subject = yield* Config.NonEmptyString("VAPID_SUBJECT")
      const publicKey = yield* Config.NonEmptyString("VAPID_PUBLIC_KEY")
      const privateKey = yield* Config.Redacted("VAPID_PRIVATE_KEY")

      const details = yield* Effect.try({
        try: () =>
          generateRequestDetails(target, JSON.stringify(message), {
            TTL: 300,
            contentEncoding: "aes128gcm",
            vapidDetails: { subject, publicKey, privateKey: Redacted.value(privateKey) }
          }),
        catch: (cause) => new SendError({ reason: "Push", cause })
      })

      const headers = Object.fromEntries(Object.entries(details.headers).map(([key, value]) => [key, String(value)]))

      return HttpClientRequest.post(target.endpoint).pipe(
        HttpClientRequest.bodyUint8Array(details.body),
        HttpClientRequest.setHeaders(headers)
      )
    }
  }
})

const logFailure = (cause: Cause.Cause<unknown>) => Effect.logWarning("Notification delivery failed", cause)

/**
 * Requests never follow redirects. A timeout or server error may follow a committed remote send.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const deliver = Effect.fn("Notifications.deliver")(
  function*(target: typeof destination.Type, message: Message, key: string) {
    const request = yield* prepare(target, message, key).pipe(Effect.tapCause(logFailure), Effect.option)

    if (request._tag === "None" || request.value === undefined) {
      return { outcome: "failed", status: null } satisfies Result
    }

    if (Effect.isEffect(request.value)) {
      const sent = yield* request.value.pipe(
        Effect.timeout("10 seconds"),
        Effect.tapCause(logFailure),
        Effect.isSuccess
      )
      return { outcome: sent ? "accepted" : "unknown", status: null } satisfies Result
    }
    const response = yield* HttpClient.execute(request.value).pipe(
      Effect.provideService(FetchHttpClient.RequestInit, { redirect: "manual" }),
      Effect.provideService(HttpClient.TracerDisabledWhen, () => true),
      Effect.timeout("5 seconds"),
      Effect.tapCause(logFailure),
      Effect.option
    )

    if (response._tag === "None") return { outcome: "unknown", status: null } satisfies Result

    const status = response.value.status

    if (status === 429) return { outcome: "pending", status } satisfies Result
    if (status >= 500 || status === 408) return { outcome: "unknown", status } satisfies Result
    if (status >= 200 && status < 300) return { outcome: "accepted", status } satisfies Result

    return { outcome: "rejected", status } satisfies Result
  },
  outside("notifications.deliver")
)
