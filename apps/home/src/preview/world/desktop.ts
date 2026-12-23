/**
 * The desktop slice: the installed apps the launcher shows, each with the state the panel puts it in, the machines
 * the health widget counts, and what the live widgets display.
 * @stability unstable
 * @since 0.0.1
 */
import type { Cast, CastApp } from "../cast.ts"
import { homeId } from "./ids.ts"

/**
 * How an app is doing. `open` serves its page. `updating` installs a new release. `failed` did not start.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type AppState = "open" | "updating" | "failed"

/**
 * One installed app and its state.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface DesktopApp extends CastApp {
  readonly state: AppState
  /** The installation id the live widgets address. */
  readonly installation: string
}

/**
 * One worker machine.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Machine {
  readonly id: string
  readonly name: string
  readonly heartbeat: number | null
  readonly draining: boolean
}

/**
 * The desktop slice.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Desktop {
  readonly apps: ReadonlyArray<DesktopApp>
  readonly machines: ReadonlyArray<Machine>
  /** The Journal writing goal: whether today's goal is done, per notebook. */
  readonly goals: Readonly<Record<string, boolean>>
}

/**
 * The desktop slice of `cast`. Every app starts open.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const makeDesktop = (cast: Cast, now: number): Desktop => ({
  apps: cast.apps.map((app, index) => ({
    ...app,
    state: "open",
    installation: "00000000-0000-4000-8000-" + String(300 + index).padStart(12, "0")
  })),
  machines: Array.from({ length: cast.machines }, (_, index) => ({
    id: homeId("machine", index + 1),
    name: index === 0 ? "vps-primary" : "worker-" + (index + 1),
    heartbeat: now - (index + 1) * 15_000,
    draining: false
  })),
  goals: {}
})
