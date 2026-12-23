/**
 * The activity slice: notifications, recent runs and approvals waiting for the owner. Each row names an app of the
 * cast, so the feeds and the launcher agree.
 * @stability unstable
 * @since 0.0.1
 */
import type { Cast } from "../cast.ts"
import { homeId } from "./ids.ts"

/**
 * One feed row, in the shape the dashboard serves. `updated` is Unix milliseconds.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Row {
  readonly id: string
  readonly app: string
  readonly title: string
  readonly updated: number
  readonly status: string
}

/**
 * The activity slice. Rows are newest first.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Activity {
  readonly inbox: ReadonlyArray<Row>
  readonly runs: ReadonlyArray<Row>
  readonly approvals: ReadonlyArray<Row>
}

const notices = ["Backup finished", "New sign-in from a laptop", "Storage almost full", "Account sync failed"]
// A run's title is its job, and its status the raw run state, as the server sends them.
const jobs = ["account.sync", "search.rebuild", "digest.send", "photos.import"]
const runStatuses = ["completed", "failed", "running", "completed"]

// Rows are spread a few minutes apart so the feeds sort and paginate like a real history.
const rows = (
  count: number,
  apps: ReadonlyArray<string>,
  now: number,
  row: (index: number, app: string) => {
    readonly id: string
    readonly title: string
    readonly status: string
  }
) =>
  Array.from({ length: count }, (_, index) => {
    const app = apps[index % apps.length]!

    return { ...row(index, app), app, updated: now - (index + 1) * 7 * 60_000 }
  })

/**
 * The activity slice of `cast`.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const makeActivity = (cast: Cast, now: number): Activity => {
  const apps = ["system", ...cast.apps.map((app) => app.id)]

  return {
    inbox: rows(cast.notifications, apps, now, (index) => ({
      id: homeId("notice", index + 1),
      title: notices[(index + 3) % notices.length]!,
      status: index < Math.ceil(cast.notifications / 2) ? "Unread" : "Read"
    })),
    runs: rows(cast.runs, apps, now, (index) => ({
      id: homeId("run", index + 1),
      title: jobs[index % jobs.length]!,
      status: runStatuses[(index + 1) % runStatuses.length]!
    })),
    approvals: rows(cast.approvals, apps, now, (index) => ({
      id: homeId("approval", index + 1),
      title: "Allow access to files",
      status: "Pending"
    }))
  }
}
