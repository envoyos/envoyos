/**
 * The preview's world: one slice per domain, each built from the scenario's cast and the tab's fixed `now`. It is
 * plain data, so a replayed world compares equal to the one it replays.
 * @stability unstable
 * @since 0.0.1
 */
import type { Setup } from "@envoyos/react-host/setup/preview/World"

import type { Cast } from "../cast.ts"
import { type Account, makeAccount } from "./account.ts"
import { type Activity, makeActivity } from "./activity.ts"
import { type Desktop, makeDesktop } from "./desktop.ts"
import { type Intents, makeIntents } from "./intents.ts"
import { makeNotifications, type Notifications } from "./notifications.ts"
import { makeSetup } from "./setup.ts"
import { makeShell, type Shell } from "./shell.ts"

/**
 * The whole world.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface World {
  readonly now: number
  readonly account: Account
  readonly desktop: Desktop
  readonly intents: Intents
  readonly activity: Activity
  readonly notifications: Notifications
  readonly setup: Setup
  readonly shell: Shell
}

/**
 * The world of `cast` at `now`.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const makeWorld = (cast: Cast, now: number): World => ({
  now,
  account: makeAccount(cast, now),
  desktop: makeDesktop(cast, now),
  intents: makeIntents(cast, now),
  activity: makeActivity(cast, now),
  notifications: makeNotifications(cast, now),
  setup: makeSetup(cast, now),
  shell: makeShell(cast, now)
})
