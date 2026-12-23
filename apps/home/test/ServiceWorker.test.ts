/**
 * Tests what Home's service worker shows for a push and where a click goes.
 */
import { assert, it } from "@effect/vitest"
import { Effect } from "effect"

import { type AlertScope, listen, renewSubscription } from "../src/features/notifications/model/alerts.ts"

const listeners = new Map<string, (event: unknown) => void>()
const shown: Array<NotificationOptions & { readonly title: string; readonly renotify?: boolean }> = []
const opened: Array<string> = []
const focused: Array<string> = []
let windows: Array<string> = []
const posted: Array<{ readonly url: string; readonly body: unknown }> = []

const scope = {
  location: new URL("https://example.com/sw.js?console=https%3A%2F%2Fconsole.example.com&device=phone"),
  addEventListener: (type: string, listener: (event: unknown) => void) => listeners.set(type, listener),
  registration: {
    showNotification: (title: string, options: NotificationOptions) => shown.push({ title, ...options })
  },
  clients: {
    openWindow: (url: string) => opened.push(url),
    matchAll: () => Promise.resolve(windows.map((url) => ({ url, focus: () => focused.push(url) })))
  },
  fetch: (url: URL, init: RequestInit) => {
    posted.push({ url: String(url), body: JSON.parse(String(init.body)) })
    return Promise.resolve(new Response(null))
  }
} as unknown as AlertScope

listen(scope)

const push = (body: string) => {
  shown.length = 0
  listeners.get("push")?.({ data: { text: () => body }, waitUntil: () => undefined })

  return shown[0]
}

const message = (fields: Record<string, unknown>) =>
  JSON.stringify({ v: 1, title: "Workspace", text: "You have a new notification.", urgency: "normal", ...fields })

// Resolves to the URL a click opened in a new window, after the worker looked for one already open.
const click = (data: unknown) =>
  Effect.promise(() => {
    opened.length = 0
    let settled: unknown

    listeners.get("notificationclick")?.({
      notification: { data, close: () => undefined },
      waitUntil: (work: unknown) => (settled = work)
    })

    return Promise.resolve(settled).then(() => opened[0])
  })

it("shows a generic alert for a body that is not a push message", () => {
  assert.deepStrictEqual(push("not json"), {
    title: "New notification",
    body: "Open your inbox to read it.",
    requireInteraction: false,
    data: { link: "https://example.com/" }
  })
})

it("shows the alert's title in its own tray entry, so it never replaces an earlier alert", () => {
  const options = push(message({ title: "Approval requested", urgency: "urgent" }))

  assert.strictEqual(options?.title, "Approval requested")
  assert.strictEqual(options?.body, "You have a new notification.")
  assert.isUndefined(options?.tag)
  assert.isTrue(options?.requireInteraction)
})

it.effect("keeps a link to Home or the configured Console and opens it on click", () =>
  Effect.gen(function*() {
    const options = push(message({ link: "https://console.example.com/inbox" }))

    assert.strictEqual(yield* click(options?.data), "https://console.example.com/inbox")
    assert.strictEqual(
      yield* click({ link: "https://example.com/?panel=settings" }),
      "https://example.com/?panel=settings"
    )
  }))

it.effect("focuses a window already open at the link instead of opening another", () =>
  Effect.gen(function*() {
    windows = ["https://example.com/", "https://console.example.com/inbox"]

    assert.isUndefined(yield* click({ link: "https://console.example.com/inbox" }))
    assert.deepStrictEqual(focused, ["https://console.example.com/inbox"])

    windows = []
  }))

it.effect("opens Home's root for a link on a foreign origin", () =>
  Effect.gen(function*() {
    assert.deepStrictEqual(push(message({ link: "https://evil.example/inbox" }))?.data, {
      link: "https://example.com/"
    })
    assert.strictEqual(yield* click({ link: "https://evil.example/inbox" }), "https://example.com/")
    assert.strictEqual(yield* click({ link: "javascript:alert(1)" }), "https://example.com/")
    assert.strictEqual(yield* click(undefined), "https://example.com/")
  }))

it.effect("moves the device's channel to the subscription the browser replaced the old one with", () =>
  Effect.gen(function*() {
    const subscription = (endpoint: string, auth: string) => ({
      options: { applicationServerKey: null },
      toJSON: () => ({ endpoint, keys: { p256dh: "key-" + auth, auth } })
    })

    yield* renewSubscription(
      scope,
      subscription("https://fcm.googleapis.com/fcm/send/old", "old-secret") as unknown as PushSubscription,
      subscription("https://fcm.googleapis.com/fcm/send/new", "new-secret") as unknown as PushSubscription
    )

    assert.deepStrictEqual(posted, [{
      url: "https://example.com/system/notifications/push/renew",
      body: {
        device: "phone",
        previous: { endpoint: "https://fcm.googleapis.com/fcm/send/old", auth: "old-secret" },
        subscription: {
          endpoint: "https://fcm.googleapis.com/fcm/send/new",
          keys: { p256dh: "key-new-secret", auth: "new-secret" }
        }
      }
    }])
  }))
