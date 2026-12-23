/**
 * This browser's push subscription: the service worker, the permission prompt and the subscription the push service
 * issues. A preview replaces it with a simulated device, because a real subscription reaches the browser's push
 * service.
 * @stability unstable
 * @since 0.0.1
 */
import type { PushDestination } from "@envoyos/protocol/Notifications"
import { origins } from "@envoyos/react/Branding"
import { Effect, Option, Schema } from "effect"

/**
 * This browser could not subscribe or unsubscribe.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class PushFailed extends Schema.TaggedError<PushFailed>()("PushFailed", {
  reason: Schema.Literals(["PermissionDenied", "WorkerUnavailable", "SubscriptionFailed"])
}) {}

/**
 * The parts of a subscription Core stores: the push service URL and the keys that encrypt each message.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Subscription = Pick<typeof PushDestination.Type, "endpoint" | "keys">

/**
 * A device that can hold one push subscription for Home.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface PushDevice {
  /** Whether this browser supports web push at all. */
  readonly supported: boolean
  /** The subscription this browser holds, if any. */
  readonly current: Effect.Effect<Option.Option<Subscription>, PushFailed>
  /** Ask for permission. Call it first in a click handler: browsers prompt only during a user gesture. */
  readonly allow: Effect.Effect<void, PushFailed>
  /**
   * Register the worker and subscribe with the workspace's VAPID public key. A subscription this browser holds for the
   * same key is reused. One made with an earlier key is ended first, because its push service refuses every send.
   */
  readonly subscribe: (publicKey: string) => Effect.Effect<Subscription, PushFailed>
  /** End the subscription this browser holds. Nothing happens without one. */
  readonly unsubscribe: Effect.Effect<void, PushFailed>
}

const Keys = Schema.Struct({
  endpoint: Schema.String,
  keys: Schema.Struct({ p256dh: Schema.String, auth: Schema.String })
})

const subscriptionOf = (subscription: PushSubscription | null) =>
  Option.map(Schema.decodeUnknownOption(Keys)(subscription?.toJSON()), ({ endpoint, keys }) => ({ endpoint, keys }))

const failed = (reason: PushFailed["reason"]) => () => new PushFailed({ reason })

// Pages that never subscribed never register the worker, so the desktop does not fetch it.
const registration = Effect.tryPromise({
  try: () => navigator.serviceWorker.getRegistration("/"),
  catch: failed("WorkerUnavailable")
})

// The worker opens alert links on Home's origin or on this Console origin only. It names this device when it renews
// the push channel after the browser replaces the subscription.
const worker = () =>
  "/sw.js?console=" + encodeURIComponent(origins("home").console) + "&device=" + encodeURIComponent(deviceId())

// VAPID keys travel as base64url. Every browser accepts the decoded bytes.
const keyBytes = (key: string) =>
  Uint8Array.from(atob(key.replaceAll("-", "+").replaceAll("_", "/")), (character) => character.charCodeAt(0))

const sameKey = (held: ArrayBuffer | null, key: Uint8Array) => {
  const bytes = held ? new Uint8Array(held) : undefined

  return bytes?.length === key.length && bytes.every((byte, index) => byte === key[index])
}

/**
 * The browser's own push support.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const browserPush: PushDevice = {
  supported: typeof navigator !== "undefined" && "serviceWorker" in navigator && typeof PushManager !== "undefined" &&
    typeof Notification !== "undefined",
  current: Effect.gen(function*() {
    const held = yield* registration
    if (!held) return Option.none()

    return subscriptionOf(
      yield* Effect.tryPromise({ try: () => held.pushManager.getSubscription(), catch: failed("SubscriptionFailed") })
    )
  }),
  allow: Effect.tryPromise({ try: () => Notification.requestPermission(), catch: failed("PermissionDenied") }).pipe(
    Effect.filterOrFail((permission) => permission === "granted", failed("PermissionDenied")),
    Effect.asVoid
  ),
  subscribe: Effect.fnUntraced(function*(publicKey) {
    yield* Effect.tryPromise({
      try: () => navigator.serviceWorker.register(worker(), { scope: "/", updateViaCache: "none" }),
      catch: failed("WorkerUnavailable")
    })

    const ready = yield* Effect.tryPromise(() => navigator.serviceWorker.ready).pipe(
      Effect.timeout("30 seconds"),
      Effect.mapError(failed("WorkerUnavailable"))
    )

    const applicationServerKey = keyBytes(publicKey)
    const held = yield* Effect.tryPromise({
      try: () => ready.pushManager.getSubscription(),
      catch: failed("SubscriptionFailed")
    })

    const current = held && sameKey(held.options.applicationServerKey, applicationServerKey) ? held : undefined

    if (held && !current) {
      yield* Effect.tryPromise({ try: () => held.unsubscribe(), catch: failed("SubscriptionFailed") })
    }

    const subscription = current ?? (yield* Effect.tryPromise({
      try: () => ready.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey }),
      catch: failed("SubscriptionFailed")
    }))

    return yield* Option.match(subscriptionOf(subscription), {
      onNone: () => Effect.fail(new PushFailed({ reason: "SubscriptionFailed" })),
      onSome: Effect.succeed
    })
  }),
  unsubscribe: Effect.gen(function*() {
    const held = yield* registration
    const subscription = held
      ? yield* Effect.tryPromise({ try: () => held.pushManager.getSubscription(), catch: failed("SubscriptionFailed") })
      : null
    if (!subscription) return

    yield* Effect.tryPromise({ try: () => subscription.unsubscribe(), catch: failed("SubscriptionFailed") })
  })
}

const deviceKey = "home.push.device"

/**
 * The key that names this browser in Core, kept in local storage so registering again replaces the same channel.
 * Without storage, each registration names a new device.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function deviceId() {
  try {
    const saved = localStorage.getItem(deviceKey)
    if (saved) return saved

    const created = crypto.randomUUID()
    localStorage.setItem(deviceKey, created)
    return created
  } catch {
    return crypto.randomUUID()
  }
}

/**
 * The channel label Console shows for this browser, such as "Home on macOS".
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function deviceLabel() {
  const platform = (navigator as Navigator & { readonly userAgentData?: { readonly platform?: string } })
    .userAgentData?.platform?.trim()

  return "Home on " + (platform || "this browser")
}
