/**
 * The settings domain's actions: delivery rules, delivery channels and the Telegram link, named `settings.<verb>`.
 * Write handlers and the panel use the same ones, so both replay after a reload.
 * @stability unstable
 * @since 0.0.1
 */
import * as Store from "@envoyos/preview/Store"
import type { DestinationRegistration, Preference } from "@envoyos/protocol/Notifications"
import { Missing } from "@envoyos/sdk/Errors"
import { Result } from "effect"

import type { Channel, SettingsSlice, TelegramState } from "../world/settings.ts"
import type { World } from "../world/World.ts"

// Delivery settings live under the settings resource, which refreshes channels, rules and the Telegram check.
const event = (id: string, name: string): Store.Event => ({ resource: "settings", id, name })

const withSettings = (world: World, patch: Partial<SettingsSlice>): World => ({
  ...world,
  settings: { ...world.settings, ...patch }
})

const withChannel = (world: World, id: string, update: (channel: Channel) => Channel) =>
  world.settings.channels.some((channel) => channel.id === id)
    ? Store.change(
      withSettings(world, {
        channels: world.settings.channels.map((channel) => channel.id === id ? update(channel) : channel)
      }),
      event(id, "channel.changed")
    )
    : Result.fail(new Missing({}))

/**
 * Save a delivery rule. A rule for the same app and category replaces the old one.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const savePreference = Store.defineAction(
  "settings.savePreference",
  (world: World, saved: typeof Preference.Type) => {
    const others = world.settings.preferences.filter((item) =>
      item.app !== saved.app || item.category !== saved.category
    )

    return Store.change(
      withSettings(world, { preferences: [...others, saved] }),
      event(saved.app + "/" + saved.category, "delivery.saved")
    )
  }
)

/**
 * Register a delivery channel under `id`. It waits for its verification code. Registering an existing `id` again
 * restarts its verification, as the server does for the same destination.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const registerChannel = Store.defineAction(
  "settings.registerChannel",
  (world: World, id: string, registration: typeof DestinationRegistration.Type) => {
    const { destination } = registration
    const channel: Channel = {
      id,
      label: registration.label,
      kind: destination.kind,
      origin: destination.kind === "push" ? "https://home.example.com" : null,
      device: destination.kind === "push" ? destination.device : null,
      created: world.now,
      verified: null,
      disabled: null
    }

    const current = world.settings.channels
    const channels = current.some((item) => item.id === id)
      ? current.map((item) => item.id === id ? channel : item)
      : [...current, channel]

    return Store.change(withSettings(world, { channels }), event(id, "channel.registered"))
  }
)

/**
 * Verify a channel with its code. While the panel makes every code wrong, the channel stays unverified.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const verifyChannel = Store.defineAction(
  "settings.verifyChannel",
  (world: World, id: string) =>
    withChannel(
      world,
      id,
      (channel) => world.settings.verification ? { ...channel, verified: world.now, disabled: null } : channel
    )
)

/**
 * Disable a delivery channel.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const disableChannel = Store.defineAction(
  "settings.disableChannel",
  (world: World, id: string) => withChannel(world, id, (channel) => ({ ...channel, disabled: world.now }))
)

/**
 * Put the Telegram link into `state`.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const setTelegram = Store.defineAction(
  "settings.telegram",
  (world: World, state: TelegramState) =>
    Store.change(withSettings(world, { telegram: state }), event("telegram", "telegram.changed"))
)

/**
 * Accept or refuse every verification code.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const setVerification = Store.defineAction(
  "settings.verification",
  (world: World, accepted: boolean) => Store.change(withSettings(world, { verification: accepted }))
)

/**
 * Every settings action.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const settingsActions: ReadonlyArray<Store.AnyAction<World>> = [
  savePreference,
  registerChannel,
  verifyChannel,
  disableChannel,
  setTelegram,
  setVerification
]
