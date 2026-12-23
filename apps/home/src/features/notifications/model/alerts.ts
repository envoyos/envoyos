/// <reference lib="webworker" />

/**
 * What Home's service worker does with a push and with a click on the alert it shows.
 *
 * Core sends a `PushMessage` as JSON. Any other body shows a generic alert. A link opens only on Home's own origin or
 * on the Console origin in the worker URL's `console` search parameter. Any other link opens Home's root, so a forged
 * or stale payload cannot send the owner to a foreign site. Alerts share one tray entry, and each new one sounds again.
 * @stability unstable
 * @since 0.0.1
 */
import { PushMessage } from "@envoyos/protocol/Notifications"
import { Option, Schema } from "effect"

/**
 * The parts of the worker scope the alerts use.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type AlertScope = Pick<ServiceWorkerGlobalScope, "addEventListener" | "location" | "registration" | "clients">

const decodeMessage = Schema.decodeUnknownOption(Schema.fromJsonString(PushMessage))

const isLinked = Schema.is(Schema.Struct({ link: Schema.String }))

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

    // `renotify` is missing from TypeScript's DOM types. Without it a replacement in the same tray entry is silent.
    const options: NotificationOptions & { readonly renotify: boolean } = {
      body: message?.text ?? "Open your inbox to read it.",
      tag: "workspace-inbox",
      renotify: true,
      requireInteraction: message?.urgency === "urgent",
      data: { link: target(message?.link) }
    }

    event.waitUntil(worker.registration.showNotification(message?.title ?? "New notification", options))
  })

  worker.addEventListener("notificationclick", (event) => {
    event.notification.close()

    const data: unknown = event.notification.data

    // Checked again: a notification shown by an earlier worker version may carry any data.
    event.waitUntil(worker.clients.openWindow(target(isLinked(data) ? data.link : undefined)))
  })
}
