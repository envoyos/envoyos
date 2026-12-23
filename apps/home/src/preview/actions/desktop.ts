/**
 * Desktop transitions: put an app into its open, updating or failed state. Each change also writes the run and the
 * notice production would, so the feeds tell the same story as the launcher.
 * @stability unstable
 * @since 0.0.1
 */
import * as Store from "@envoyos/preview/Store"
import { Missing } from "@envoyos/sdk/Errors"
import { Result } from "effect"

import type { Row } from "../world/activity.ts"
import type { AppState } from "../world/desktop.ts"
import { created, homeId } from "../world/ids.ts"
import type { World } from "../world/World.ts"

const outcomes: Record<AppState, { readonly run: string; readonly status: string; readonly notice?: string }> = {
  open: { run: "Start", status: "completed" },
  updating: { run: "Update", status: "running" },
  failed: { run: "Start", status: "failed", notice: "didn’t start. Check its logs in Console." }
}

/**
 * Put app `id` into `state`.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const setAppState = Store.defineAction("desktop.setAppState", (world: World, id: string, state: AppState) => {
  const app = world.desktop.apps.find((candidate) => candidate.id === id)
  if (!app) return Result.fail(new Missing())

  const outcome = outcomes[state]
  const run: Row = {
    id: homeId("run", created + world.activity.runs.length + 1),
    app: id,
    title: outcome.run + " " + app.name,
    updated: world.now,
    status: outcome.status
  }
  const notice: ReadonlyArray<Row> = outcome.notice
    ? [{
      id: homeId("notice", created + world.activity.inbox.length + 1),
      app: id,
      title: app.name + " " + outcome.notice,
      updated: world.now,
      status: "Unread"
    }]
    : []

  return Store.change(
    {
      ...world,
      desktop: {
        ...world.desktop,
        apps: world.desktop.apps.map((candidate) => candidate.id === id ? { ...candidate, state } : candidate)
      },
      activity: { ...world.activity, runs: [run, ...world.activity.runs], inbox: [...notice, ...world.activity.inbox] }
    },
    { resource: "app", id, name: "app." + state }
  )
})

/**
 * Mark the Journal writing goal of `notebook` done or not, as the widget's "Wrote today" job does.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const recordGoal = Store.defineAction(
  "desktop.recordGoal",
  (world: World, installation: string, notebook: string, done: boolean) => {
    if (!world.desktop.apps.some((app) => app.installation === installation)) return Result.fail(new Missing())

    return Store.change(
      { ...world, desktop: { ...world.desktop, goals: { ...world.desktop.goals, [notebook]: done } } },
      { app: "system", resource: "widget", id: installation, name: "widget.goal" }
    )
  }
)

/**
 * Every desktop action.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const desktopActions = [setAppState, recordGoal]
