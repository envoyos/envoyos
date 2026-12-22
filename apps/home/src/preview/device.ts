/**
 * A simulated push device. It grants permission and hands out a subscription without reaching a push service, and
 * remembers it for the tab, so a reload keeps this device on.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Option } from "effect"

import type { PushDevice, Subscription } from "../features/notifications/model/pushDevice.ts"

const key = "home.preview.push"

// Shaped like a real subscription, so Core's destination schema accepts it.
const subscription: Subscription = {
  endpoint: "https://fcm.googleapis.com/fcm/send/preview-device",
  keys: { p256dh: "B" + "p".repeat(86), auth: "a".repeat(22) }
}

const held = () => {
  try {
    return sessionStorage.getItem(key) === "1"
  } catch {
    return false
  }
}

const hold = (value: boolean) => {
  try {
    if (value) sessionStorage.setItem(key, "1")
    else sessionStorage.removeItem(key)
  } catch {
    // Without storage, the device forgets its subscription on reload, as a cleared browser would.
  }
}

/**
 * The simulated device for one tab.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const previewPush = (): PushDevice => {
  let subscribed = held()

  return {
    supported: true,
    current: Effect.sync(() => subscribed ? Option.some(subscription) : Option.none()),
    allow: Effect.void,
    subscribe: () =>
      Effect.sync(() => {
        subscribed = true
        hold(true)

        return subscription
      }),
    unsubscribe: Effect.sync(() => {
      subscribed = false
      hold(false)
    })
  }
}
