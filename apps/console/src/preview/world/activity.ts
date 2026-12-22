/**
 * The activity slice: the owner's inbox. Each notification names an app from the cast by slug, and the ones about a
 * run or an approval point at records of the execution slice.
 * @stability unstable
 * @since 0.0.1
 */
import type { Cast } from "../cast.ts"
import { previewId } from "../ids.ts"
import type { Served } from "../served.ts"
import { execution as executionOf } from "./execution.ts"

/**
 * One inbox notification.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Notification = Served<"notifications", "list">["items"][number]

/**
 * The activity slice. Notifications are newest first.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ActivitySlice {
  readonly notifications: ReadonlyArray<Notification>
  /** Ids of archived notifications, which the inbox no longer lists. */
  readonly archived: ReadonlyArray<string>
}

/**
 * The notifications the inbox lists: every one the owner has not archived.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const inboxOf = (slice: ActivitySlice): ReadonlyArray<Notification> =>
  slice.archived.length === 0
    ? slice.notifications
    : slice.notifications.filter((item) => !slice.archived.includes(item.id))

const minute = 60_000

type Content = Notification["content"]

/**
 * The notification a failed run raises.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const runFailed = (app: string, run: string, failure: string | null): Content => ({
  app,
  category: "runs",
  urgency: "high",
  title: "A run failed",
  summary: failure ?? "The run stopped before it finished. Open it to retry.",
  dedupe: "run:" + run,
  resource: { type: "run", id: run }
})

/**
 * The notification a run waiting for approval raises.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const approvalRequested = (app: string, approval: string, job: string): Content => ({
  app,
  category: "approvals",
  urgency: "high",
  title: "Approval needed",
  summary: "A " + job + " run is waiting for your approval.",
  dedupe: "approval:" + approval,
  resource: { type: "approval", id: approval }
})

const notices: ReadonlyArray<Omit<Content, "app" | "dedupe">> = [
  {
    category: "storage",
    urgency: "normal",
    title: "Review Drive access",
    summary: "Drive needs permission to read files in your shared folder. Review the folder permissions in Drive."
  },
  {
    category: "backups",
    urgency: "normal",
    title: "Weekly backup verified",
    summary: "The latest backup passed the restore check."
  },
  {
    category: "search",
    urgency: "normal",
    title: "Index rebuilt",
    summary: "Search is up to date. New files are ready to find."
  },
  {
    category: "digest",
    urgency: "normal",
    title: "Your weekly digest is ready",
    summary: "Open Tide to read this week's summary."
  }
]

/**
 * Build the activity slice from the cast and the tab's `now`. It reads the execution slice the same cast builds, so
 * its notifications name the same runs and approvals.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const activity = (cast: Cast, now: number): ActivitySlice => {
  const execution = executionOf(cast, now)
  const slugs = new Map(cast.platform.apps.map((app) => [app.id, app.slug]))
  const failed = execution.runs.filter((run) => run.status === "failed")
  const pending = execution.approvals.filter((approval) => approval.decision === null)
  const apps = cast.platform.apps

  const contentAt = (index: number): Content => {
    const run = failed[index / 3]
    if (index % 3 === 0 && run) return runFailed(slugs.get(run.app) ?? "system", run.id, run.failure)

    const approval = pending[(index - 1) / 3]
    if (index % 3 === 1 && approval) {
      return approvalRequested(slugs.get(approval.app) ?? "system", approval.id, approval.job)
    }

    const notice = notices[index % notices.length]!
    return { ...notice, app: apps[index % apps.length]?.slug ?? "system", dedupe: "notice:" + index }
  }

  return {
    notifications: Array.from({ length: cast.activity.notifications }, (_, index) => ({
      id: previewId("notification", index),
      content: contentAt(index),
      updated: now - (index * 37 + 3) * minute,
      count: index % 4 === 2 ? 3 : 1,
      read: index < 3 ? null : now - index * 30 * minute
    })),
    archived: []
  }
}

/**
 * A notification's delivery history: sent on Telegram, held for quiet hours on email.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const deliveryHistoryOf = (notification: Notification): Served<"notifications", "inspect"> => {
  const delivery = {
    content: notification.content,
    batch: null,
    attempts: 1,
    status: null,
    started: notification.updated,
    finished: notification.updated + 2_000
  }

  return {
    id: notification.id,
    action: notification.content.resource
      ? {
        label: "Open " + notification.content.resource.type,
        path: "/" + notification.content.resource.type + "s/" + notification.content.resource.id
      }
      : null,
    history: [
      {
        ...delivery,
        id: previewId("delivery", 2 * Number.parseInt(notification.id.slice(-12), 16)),
        at: notification.updated,
        channel: previewId("delivery", 1_000_000),
        label: "Telegram",
        reason: "Accepted",
        state: "sent",
        due: null
      },
      {
        ...delivery,
        id: previewId("delivery", 2 * Number.parseInt(notification.id.slice(-12), 16) + 1),
        at: notification.updated,
        channel: previewId("delivery", 1_000_001),
        label: "Email",
        reason: "Quiet hours",
        state: "pending",
        due: notification.updated + 42 * minute,
        finished: null
      }
    ]
  }
}
