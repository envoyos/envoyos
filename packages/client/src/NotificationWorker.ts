/// <reference lib="webworker" />

/**
 * Publish this module on the application's own origin to receive generic push alerts.
 *
 * @stability unstable
 * @since 0.0.1
 */
const worker = globalThis as unknown as ServiceWorkerGlobalScope

worker.addEventListener("push", (event) => {
  const message = event.data?.json()

  event.waitUntil(worker.registration.showNotification("Personal OS", {
    body: message?.text ?? "Open the inbox to check for updates.",
    tag: "workspace-inbox"
  }))
})

worker.addEventListener("notificationclick", (event) => {
  event.notification.close()

  const inbox = new URL("/system/notifications", worker.location.origin)
  inbox.hostname = inbox.hostname.replace(/^[^.]+\./, "api.")

  event.waitUntil(worker.clients.openWindow(inbox.href))
})
