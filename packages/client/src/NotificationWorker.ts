/// <reference lib="webworker" />

/**
 * Publish this module on the application's own origin to receive generic push alerts. Register it with a `console`
 * search parameter that holds the Console origin, for example `/push.js?console=https%3A%2F%2Fconsole.example.com`.
 * A click opens that Console's Inbox. Without an `https:` Console origin, a click opens the application's own root.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Option, Schema } from "effect"

const worker = globalThis as unknown as ServiceWorkerGlobalScope

const decodeMessage = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Struct({ text: Schema.String })))

worker.addEventListener("push", (event) => {
  const message = Option.getOrUndefined(decodeMessage(event.data?.text()))

  event.waitUntil(worker.registration.showNotification("EnvoyOS", {
    body: message?.text ?? "Open the inbox to check for updates.",
    tag: "workspace-inbox"
  }))
})

worker.addEventListener("notificationclick", (event) => {
  event.notification.close()

  const configured = URL.parse(new URL(worker.location.href).searchParams.get("console") ?? "")
  const target = configured?.protocol === "https:"
    ? new URL("/inbox", configured.origin)
    : new URL("/", worker.location.origin)

  event.waitUntil(worker.clients.openWindow(target.href))
})
