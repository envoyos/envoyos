/**
 * Provider-independent channel delivery with signed Web Push requests and sanitized outcomes.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { PublishCommand, SNSClient } from "@aws-sdk/client-sns"
import { outside } from "@envoyos/database/Isolation"
import type { Destination, Notification, PushMessage } from "@envoyos/protocol/Notifications"
import { type Cause, Effect, Redacted, Schema } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"
import { generateRequestDetails } from "web-push"

import { NotificationsConfig } from "./NotificationsConfig.ts"
import type { transportOutcomes } from "./Schema.ts"
import { sendMessage } from "./telegram/Delivery.ts"

/**
 * A status code is evidence of acceptance, never of human receipt.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Result = { outcome: typeof transportOutcomes[number]; status: number | null }

/**
 * What a channel sends. `title` and `urgency` reach only web push, whose payload is encrypted to the device. Email,
 * SMS and Telegram carry the text and link alone, so alert details never reach those providers.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Message = {
  readonly text: string
  readonly link?: string
  readonly title?: string
  readonly urgency?: Notification["urgency"]
  readonly buttons?: ReadonlyArray<{ label: string; token: string }>
}

// Urgent alerts wake a device in Doze and wait a day for one that is offline. Others wait an hour.
const pushDelivery = (urgency: Message["urgency"]) =>
  urgency === "urgent"
    ? { TTL: 86400, urgency: "high" as const }
    : { TTL: urgency === "high" ? 86400 : 3600, urgency: "normal" as const }

// A provider SDK refused or failed the send. The cause stays in the log, never in an outcome.
class SendError extends Schema.TaggedError<SendError>()("SendError", {
  reason: Schema.Literals(["Email", "Sms", "Push"]),
  cause: Schema.Defect()
}) {}

const prepare = Effect.fnUntraced(function*(target: typeof Destination.Type, message: Message, key: string) {
  const text = message.link ? message.text + "\n" + message.link : message.text
  const config = yield* NotificationsConfig
  const unconfigured = Effect.logWarning("Notification channel is not configured").pipe(
    Effect.annotateLogs({ kind: target.kind }),
    Effect.as(undefined)
  )

  switch (target.kind) {
    case "email": {
      const settings = config.email
      if (settings === undefined) return yield* unconfigured
      if (settings.provider === "off") return undefined

      const { from } = settings

      if (settings.provider === "smtp") {
        const { host, port, user, password: pass } = settings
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
                }).sendMail({ from, to: target.address, subject: config.name, text }),
              catch: (cause) => new SendError({ reason: "Email", cause })
            })
          ),
          Effect.asVoid
        )
      }
      if (settings.provider === "postmark") {
        const { token } = settings
        return HttpClientRequest.post("https://api.postmarkapp.com/email").pipe(
          HttpClientRequest.setHeader("X-Postmark-Server-Token", Redacted.value(token)),
          HttpClientRequest.bodyJsonUnsafe({ From: from, To: target.address, Subject: config.name, TextBody: text })
        )
      }
      const { token } = settings
      return HttpClientRequest.post("https://api.resend.com/emails").pipe(
        HttpClientRequest.bearerToken(token),
        HttpClientRequest.setHeader("idempotency-key", key),
        HttpClientRequest.bodyJsonUnsafe({ from, to: [target.address], subject: config.name, text })
      )
    }

    case "sms": {
      const settings = config.sms
      if (settings === undefined) return yield* unconfigured
      if (settings.provider === "sns") {
        const { region } = settings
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
      const { account, token, from } = settings
      return HttpClientRequest.post(
        "https://api.twilio.com/2010-04-01/Accounts/" + encodeURIComponent(account) + "/Messages.json"
      ).pipe(
        HttpClientRequest.basicAuth(account, token),
        HttpClientRequest.setHeader("I-Twilio-Idempotency-Token", key),
        HttpClientRequest.bodyUrlParams({ From: from, To: target.phone, Body: text })
      )
    }
    case "telegram":
      return yield* sendMessage(target.chat, text, message.buttons)
    case "push": {
      const settings = config.push
      if (settings === undefined) return yield* unconfigured
      const { subject, publicKey, privateKey } = settings
      const payload: PushMessage = {
        v: 1,
        title: message.title ?? config.name,
        text: message.text,
        urgency: message.urgency ?? "normal",
        ...message.link !== undefined && { link: message.link }
      }

      const details = yield* Effect.try({
        try: () =>
          generateRequestDetails(target, JSON.stringify(payload), {
            ...pushDelivery(payload.urgency),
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
 * Requests never follow redirects. A timeout or server error may follow a committed remote send. `key` is the
 * idempotency key for providers that take one (Resend and Twilio), so it must stay the same when a send is retried.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const deliver = Effect.fn("Notifications.deliver")(
  function*(target: typeof Destination.Type, message: Message, key: string) {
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
