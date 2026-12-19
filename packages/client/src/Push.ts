/// <reference lib="dom" />

/**
 * Browser-managed Web Push enrollment for one app origin.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Schema } from "effect"

import { pushClient } from "./Client.ts"

/**
 * Browser enrollment failed before the server could save a subscription.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class PushError extends Schema.TaggedError<PushError>()("PushError", {
  reason: Schema.Literals([
    "Unsupported",
    "GestureRequired",
    "PermissionDenied",
    "WorkerScopeMismatch",
    "KeysUnavailable",
    "WorkerUnavailable",
    "SubscriptionFailed"
  ])
}) {}

/**
 * Call directly from a user gesture. The module worker must control the current page. Add a `console` search
 * parameter with the Console origin to `workerUrl`, so a clicked alert opens that Console's Inbox.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const registerPush = Effect.fn("Client.registerPush")(function*(options: {
  readonly baseUrl: string | URL
  readonly csrf: string
  readonly workerUrl: string | URL
  readonly device: string
  readonly label: string
}) {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    return yield* new PushError({ reason: "Unsupported" })
  }

  if (!navigator.userActivation?.isActive) return yield* new PushError({ reason: "GestureRequired" })

  const permission = yield* Effect.tryPromise({
    try: () => Notification.requestPermission(),
    catch: () => new PushError({ reason: "PermissionDenied" })
  })

  if (permission !== "granted") return yield* new PushError({ reason: "PermissionDenied" })

  const client = yield* pushClient(options.baseUrl, options.csrf)
  const { publicKey } = yield* client.key()

  const worker = yield* Effect.tryPromise({
    try: () => navigator.serviceWorker.register(options.workerUrl, { type: "module" }),
    catch: () => new PushError({ reason: "WorkerUnavailable" })
  })
  const active = yield* Effect.tryPromise(() => navigator.serviceWorker.ready).pipe(
    Effect.timeout("30 seconds"),
    Effect.mapError(() => new PushError({ reason: "WorkerUnavailable" }))
  )

  if (active.scope !== worker.scope) return yield* new PushError({ reason: "WorkerScopeMismatch" })

  const subscription = yield* Effect.tryPromise({
    try: () => active.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: publicKey
    }),
    catch: () => new PushError({ reason: "SubscriptionFailed" })
  })

  const { keys } = subscription.toJSON()

  if (!keys?.p256dh || !keys.auth) return yield* new PushError({ reason: "KeysUnavailable" })

  return yield* client.subscribe({
    payload: {
      label: options.label,
      destination: {
        kind: "push",
        device: options.device,
        endpoint: subscription.endpoint,
        keys: { p256dh: keys.p256dh, auth: keys.auth }
      }
    }
  })
})
