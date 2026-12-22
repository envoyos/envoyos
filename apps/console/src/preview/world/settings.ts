/**
 * The settings slice: notification delivery channels, delivery rules and the Telegram link.
 * @stability unstable
 * @since 0.0.1
 */
import type { Cast } from "../cast.ts"
import { previewId } from "../ids.ts"
import type { Served } from "../served.ts"

/**
 * One delivery channel.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Channel = Served<"notifications", "channels">[number]

/**
 * Where the Telegram link stands, as `notifications.telegramCheck` reports it.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type TelegramState = Served<"notifications", "telegramCheck">["state"]

/**
 * The settings slice. `verification` is false while the panel makes every verification code wrong.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface SettingsSlice {
  readonly channels: ReadonlyArray<Channel>
  readonly preferences: Served<"notifications", "preferences">
  readonly telegram: TelegramState
  readonly verification: boolean
}

const day = 86_400_000

const channelsOf = (cast: Cast, now: number): ReadonlyArray<Channel> => {
  if (cast.scenario === "fresh") return []

  const email: Channel = {
    id: previewId("channel", 0),
    label: cast.owner.email,
    kind: "email",
    origin: null,
    device: null,
    created: now - 14 * day,
    verified: now - 14 * day,
    disabled: null
  }
  if (cast.scenario === "setup") return [email]

  const telegram: Channel = { ...email, id: previewId("channel", 1), label: "Telegram", kind: "telegram" }
  const push: Channel = {
    ...email,
    id: previewId("channel", 2),
    label: "Alex's phone",
    kind: "push",
    origin: "https://home.example.com",
    device: "phone",
    created: now - 6 * day,
    verified: now - 6 * day
  }
  const sms: Channel = {
    ...email,
    id: previewId("channel", 3),
    label: "+1 555 0100",
    kind: "sms",
    verified: null,
    created: now - day
  }
  const old: Channel = { ...push, id: previewId("channel", 4), label: "Old laptop", disabled: now - 3 * day }
  if (cast.scenario === "household") return [email, telegram, push, sms, old]

  return [
    email,
    telegram,
    push,
    sms,
    old,
    ...Array.from({ length: 20 }, (_, index): Channel => ({
      ...push,
      id: previewId("channel", 10 + index),
      label: "Device " + (index + 1),
      device: "device-" + (index + 1),
      created: now - (index + 7) * day
    }))
  ]
}

const preferencesOf = (cast: Cast): SettingsSlice["preferences"] => {
  if (cast.scenario === "fresh") return []

  const defaults = {
    app: "*",
    category: "*",
    rule: {
      channels: cast.scenario === "setup" ? ["email" as const] : ["telegram" as const, "email" as const],
      timezone: "UTC",
      urgentBypass: true,
      quiet: { start: 1320, end: 480 }
    }
  }
  if (cast.scenario === "setup") return [defaults]

  return [
    defaults,
    {
      app: "*",
      category: "activity",
      rule: { channels: ["email"], timezone: "UTC", urgentBypass: false, digest: { minute: 540 }, dailyLimit: 20 }
    },
    { app: "tide", category: "*", rule: { channels: ["push"], timezone: "UTC", urgentBypass: true } },
    { app: "photos", category: "*", rule: null }
  ]
}

/**
 * Build the settings slice from the cast and the tab's `now`.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const settings = (cast: Cast, now: number): SettingsSlice => ({
  channels: channelsOf(cast, now),
  preferences: preferencesOf(cast),
  telegram: cast.scenario === "fresh" ? "unconfigured" : cast.scenario === "setup" ? "unlinked" : "ready",
  verification: true
})
