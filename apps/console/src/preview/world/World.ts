/**
 * Console's preview world: one slice per domain, built from the scenario's cast and the tab's fixed `now`. It is
 * plain data, so the replay check can compare two worlds with `Equal.equals`.
 * @stability unstable
 * @since 0.0.1
 */
import type { Setup } from "@envoyos/react-host/setup/preview/World"

import type { Cast } from "../cast.ts"
import { access, type AccessSlice } from "./access.ts"
import { activity, type ActivitySlice } from "./activity.ts"
import { connections, type ConnectionsSlice } from "./connections.ts"
import { data, type DataSlice } from "./data.ts"
import { execution, type ExecutionSlice } from "./execution.ts"
import { intelligence, type IntelligenceSlice } from "./intelligence.ts"
import { observability, type ObservabilitySlice } from "./observability.ts"
import { platform, type PlatformSlice } from "./platform.ts"
import { settings, type SettingsSlice } from "./settings.ts"
import { setup } from "./setup.ts"

/**
 * The world.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface World {
  readonly now: number
  readonly cast: Cast
  readonly platform: PlatformSlice
  readonly execution: ExecutionSlice
  readonly data: DataSlice
  readonly access: AccessSlice
  readonly intelligence: IntelligenceSlice
  readonly connections: ConnectionsSlice
  readonly observability: ObservabilitySlice
  readonly settings: SettingsSlice
  readonly setup: Setup
  readonly activity: ActivitySlice
}

/**
 * Build the world of `cast` at `now`. Never read the clock here or in an action: use `world.now`.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const makeWorld = (cast: Cast, now: number): World => ({
  now,
  cast,
  platform: platform(cast, now),
  execution: execution(cast, now),
  data: data(cast, now),
  access: access(cast, now),
  intelligence: intelligence(cast, now),
  connections: connections(cast, now),
  observability: observability(cast, now),
  settings: settings(cast, now),
  setup: setup(cast, now),
  activity: activity(cast, now)
})
