/// <reference lib="webworker" />

/**
 * What Home's service worker does with a push, with a click on the alert it shows, and when the browser replaces its
 * push subscription.
 *
 * Core sends a `PushMessage` as JSON. Any other body shows a generic alert. A link opens only on Home's own origin or
 * on the Console origin in the worker URL's `console` search parameter. Any other link opens Home's root, so a forged
 * or stale payload cannot send the owner to a foreign site. Each alert gets its own tray entry, so a second approval
 * never hides the first. A click focuses a window already open at the link before it opens a new one.
 *
 * When the push service replaces the subscription, the worker moves the device's channel in Core to the new one. The
 * old subscription proves the request, so it needs no session. The worker URL's `device` search parameter names the
 * device. A browser that reports no old subscription cannot renew: Core disables the channel at the next refused send
 * and tells the owner.
 * @stability unstable
 * @since 0.0.1
 */
import { PushMessage } from "@envoyos/protocol/Notifications"
import { Effect, Option, Schema } from "effect"

/**
 * The parts of the worker scope the alerts use.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type AlertScope = Pick<
  ServiceWorkerGlobalScope,
  "addEventListener" | "location" | "registration" | "clients" | "fetch"
>

const decodeMessage = Schema.decodeUnknownOption(Schema.fromJsonString(PushMessage))

const isLinked = Schema.is(Schema.Struct({ link: Schema.String }))

const decodeSubscription = Schema.decodeUnknownOption(
  Schema.Struct({ endpoint: Schema.String, keys: Schema.Struct({ p256dh: Schema.String, auth: Schema.String }) })
)

/**
 * Moves this device's push channel in Core from `previous` to `current`, the subscription the browser replaced it
 * with. Without `current` it subscribes again with the old key. It does nothing without the old subscription or the
 * worker URL's `device` parameter, because Core then has no proof the request comes from this device.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const renewSubscription = Effect.fnUntraced(
  function*(worker: AlertScope, previous: PushSubscription | null, current: PushSubscription | null) {
    const device = new URL(worker.location.href).searchParams.get("device")
    const old = Option.getOrUndefined(decodeSubscription(previous?.toJSON()))

    if (!device || !previous || !old) return

    const replacement = current ?? (yield* Effect.tryPromise(() =>
      worker.registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: previous.options.applicationServerKey
      })
    ))
    const subscription = Option.getOrUndefined(decodeSubscription(replacement.toJSON()))

    if (!subscription) return

    yield* Effect.tryPromise(() =>
      worker.fetch(new URL("/system/notifications/push/renew", worker.location.origin), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          device,
          previous: { endpoint: old.endpoint, auth: old.keys.auth },
          subscription: { endpoint: subscription.endpoint, keys: subscription.keys }
        })
      })
    )
  }
)

/**
 * Show each push as an alert and open its link on click.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export function listen(worker: AlertScope) {
  const origins = () => {
    const own = new URL(worker.location.href)
    const configured = URL.parse(own.searchParams.get("console") ?? "")

    return configured?.protocol === "https:" ? [own.origin, configured.origin] : [own.origin]
  }

  const target = (link: string | undefined) => {
    const url = URL.parse(link ?? "")
    if (url && origins().includes(url.origin)) return url.href

    return new URL("/", worker.location.origin).href
  }

  worker.addEventListener("push", (event) => {
    const message = Option.getOrUndefined(decodeMessage(event.data?.text()))

    const options: NotificationOptions = {
      body: message?.text ?? "Open your inbox to read it.",
      requireInteraction: message?.urgency === "urgent",
      data: { link: target(message?.link) }
    }

    event.waitUntil(worker.registration.showNotification(message?.title ?? "New notification", options))
  })

  worker.addEventListener("notificationclick", (event) => {
    event.notification.close()

    const data: unknown = event.notification.data
    // Checked again: a notification shown by an earlier worker version may carry any data.
    const link = target(isLinked(data) ? data.link : undefined)

    event.waitUntil(
      worker.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
        const open = windows.find((client) => client.url === link)

        return open ? open.focus() : worker.clients.openWindow(link)
      })
    )
  })
}
