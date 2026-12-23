/**
 * Tests what Home's service worker shows for a push and where a click goes.
 */
import { assert, it } from "@effect/vitest"

import { type AlertScope, listen } from "../src/features/notifications/model/alerts.ts"

const listeners = new Map<string, (event: unknown) => void>()
const shown: Array<NotificationOptions & { readonly title: string; readonly renotify?: boolean }> = []
const opened: Array<string> = []

listen({
  location: new URL("https://example.com/sw.js?console=https%3A%2F%2Fconsole.example.com"),
  addEventListener: (type: string, listener: (event: unknown) => void) => listeners.set(type, listener),
  registration: {
    showNotification: (title: string, options: NotificationOptions) => shown.push({ title, ...options })
  },
  clients: { openWindow: (url: string) => opened.push(url) }
} as unknown as AlertScope)

const push = (body: string) => {
  shown.length = 0
  listeners.get("push")?.({ data: { text: () => body }, waitUntil: () => undefined })

  return shown[0]
}

const message = (fields: Record<string, unknown>) =>
  JSON.stringify({ v: 1, title: "Workspace", text: "You have a new notification.", urgency: "normal", ...fields })

const click = (data: unknown) => {
  opened.length = 0
  listeners.get("notificationclick")?.({ notification: { data, close: () => undefined }, waitUntil: () => undefined })

  return opened[0]
}

it("shows a generic alert for a body that is not a push message", () => {
  assert.deepStrictEqual(push("not json"), {
    title: "New notification",
    body: "Open your inbox to read it.",
    tag: "workspace-inbox",
    renotify: true,
    requireInteraction: false,
    data: { link: "https://example.com/" }
  })
})

it("shows the alert's title and sounds again when it replaces an earlier alert", () => {
  const options = push(message({ title: "Approval requested", urgency: "urgent" }))

  assert.strictEqual(options?.title, "Approval requested")
  assert.strictEqual(options?.body, "You have a new notification.")
  assert.isTrue(options?.renotify)
  assert.isTrue(options?.requireInteraction)
})

it("keeps a link to Home or the configured Console and opens it on click", () => {
  const options = push(message({ link: "https://console.example.com/inbox" }))

  assert.strictEqual(click(options?.data), "https://console.example.com/inbox")
  assert.strictEqual(click({ link: "https://example.com/?panel=settings" }), "https://example.com/?panel=settings")
})

it("opens Home's root for a link on a foreign origin", () => {
  assert.deepStrictEqual(push(message({ link: "https://evil.example/inbox" }))?.data, {
    link: "https://example.com/"
  })
  assert.strictEqual(click({ link: "https://evil.example/inbox" }), "https://example.com/")
  assert.strictEqual(click({ link: "javascript:alert(1)" }), "https://example.com/")
  assert.strictEqual(click(undefined), "https://example.com/")
})
