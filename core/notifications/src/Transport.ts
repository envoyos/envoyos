/**
 * Provider-independent channel delivery with signed Web Push requests and sanitized outcomes.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { destination } from "@envoyos/protocol/Notifications"
import { Config, Effect, Redacted } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"
import { generateRequestDetails } from "web-push"

/**
 * A status code is evidence of acceptance, never of human receipt.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Result = { outcome: "accepted" | "rejected" | "unknown" | "pending" | "failed"; status: number | null }

type Message = { text: string; link?: string }

const prepare = Effect.fnUntraced(function*(target: typeof destination.Type, message: Message, key: string) {
  const text = message.link ? message.text + "\n" + message.link : message.text

  switch (target.kind) {
    case "email": {
      const token = yield* Config.Redacted("ENVOYOS_RESEND_API_KEY")
      const from = yield* Config.NonEmptyString("ENVOYOS_EMAIL_FROM")

      return HttpClientRequest.post("https://api.resend.com/emails").pipe(
        HttpClientRequest.bearerToken(token),
        HttpClientRequest.setHeader("idempotency-key", key),
        HttpClientRequest.bodyJsonUnsafe({ from, to: [target.address], subject: "EnvoyOS", text })
      )
    }

    case "telegram": {
      const token = yield* Config.Redacted("ENVOYOS_TELEGRAM_BOT_TOKEN")

      if (!/^[0-9]+:[a-zA-Z0-9_-]+$/.test(Redacted.value(token))) return yield* Effect.fail("InvalidToken")

      return HttpClientRequest.post("https://api.telegram.org/bot" + Redacted.value(token) + "/sendMessage").pipe(
        HttpClientRequest.bodyJsonUnsafe({ chat_id: target.chat, text, link_preview_options: { is_disabled: true } })
      )
    }

    case "push": {
      const subject = yield* Config.NonEmptyString("ENVOYOS_VAPID_SUBJECT")
      const publicKey = yield* Config.NonEmptyString("ENVOYOS_VAPID_PUBLIC_KEY")
      const privateKey = yield* Config.Redacted("ENVOYOS_VAPID_PRIVATE_KEY")

      const details = yield* Effect.try(() => generateRequestDetails(target, JSON.stringify(message), {
        TTL: 300,
        contentEncoding: "aes128gcm",
        vapidDetails: { subject, publicKey, privateKey: Redacted.value(privateKey) }
      }))

      const headers = Object.fromEntries(Object.entries(details.headers).map(([key, value]) => [key, String(value)]))

      return HttpClientRequest.post(target.endpoint).pipe(
        HttpClientRequest.bodyUint8Array(details.body),
        HttpClientRequest.setHeaders(headers)
      )
    }
  }
})

/**
 * Requests never follow redirects. A timeout or server error may follow a committed remote send.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const deliver = Effect.fn("Notifications.deliver")(
  function*(target: typeof destination.Type, message: Message, key: string) {
    const request = yield* prepare(target, message, key).pipe(Effect.option)

    if (request._tag === "None") return { outcome: "failed", status: null } satisfies Result

    const response = yield* HttpClient.execute(request.value).pipe(
      Effect.provide(FetchHttpClient.layer),
      Effect.provideService(FetchHttpClient.RequestInit, { redirect: "manual" }),
      Effect.provideService(HttpClient.TracerDisabledWhen, () => true),
      Effect.timeout("5 seconds"),
      Effect.option
    )

    if (response._tag === "None") return { outcome: "unknown", status: null } satisfies Result

    const status = response.value.status

    if (status === 429) return { outcome: "pending", status } satisfies Result
    if (status >= 500 || status === 408) return { outcome: "unknown", status } satisfies Result
    if (status >= 200 && status < 300) return { outcome: "accepted", status } satisfies Result

    return { outcome: "rejected", status } satisfies Result
  }
)
