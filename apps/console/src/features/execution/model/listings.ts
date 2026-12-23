/**
 * How the execution lists and records show their rows.
 * @stability unstable
 * @since 0.0.1
 */
import type { Job } from "@envoyos/api/Workflows"
import { defaultFormatSettings, makeFormat } from "@envoyos/ui/format"
import { IllustrationPermissions } from "@envoyos/ui/illustrations/identity"
import { IllustrationQueue } from "@envoyos/ui/illustrations/infrastructure"
import { IllustrationEvents, IllustrationSchedules } from "@envoyos/ui/illustrations/operations"
import { IllustrationWorkflows } from "@envoyos/ui/illustrations/workspace"

import { eventColumns, sharedColumns } from "../../../components/columns.tsx"
import type { Column } from "../../../lib/collection.ts"
import { title } from "../../../lib/displayRecord.ts"
import { humanize } from "../../../lib/humanize.ts"
import { type Listing, opens, type RecordView } from "../../../lib/listing.ts"
import { RunHistory, ScheduledRuns } from "../components/RunHistory.tsx"
import type { Approval } from "./approval.ts"
import type { Event } from "./event.ts"
import { executionName, scheduleRule } from "./recordName.ts"
import type { Run } from "./run.ts"
import { runFailure } from "./runFailure.ts"
import type { Schedule } from "./schedule.ts"
import { workflowKey } from "./workflow.ts"

/**
 * The run list.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const runList: Listing<Run> = {
  columns: sharedColumns,
  name: executionName,
  link: opens("runs"),
  empty: { artwork: IllustrationWorkflows, guidance: "Runs appear when an app starts a workflow." }
}

/**
 * The queue list.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const queueList: Listing<Run> = {
  ...runList,
  hidden: ["version", "updated"],
  empty: {
    artwork: IllustrationQueue,
    title: "The queue is empty",
    guidance: "No jobs are running or waiting for a worker."
  }
}

/**
 * An event's name in words, which is also its title in lists.
 * @stability unstable
 * @category presentation
 * @since 0.0.1
 */
export const eventTitle = (row: Event) => humanize(title(row))

/**
 * The event list.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const eventList: Listing<Event> = {
  columns: [...sharedColumns, ...eventColumns],
  title: eventTitle,
  heading: "Event",
  hidden: ["causation", "correlation"],
  link: opens("events"),
  empty: {
    artwork: IllustrationEvents,
    title: "No events recorded",
    guidance: "Apps publish events when something changes."
  }
}

/**
 * The approval list.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const approvalList: Listing<Approval> = {
  columns: sharedColumns,
  link: opens("approvals"),
  empty: {
    artwork: IllustrationPermissions,
    title: "Nothing needs approval",
    guidance: "When an app needs your permission, you can review the request here."
  }
}

// Filters and groups compare this text. A recurrence is a duration, which the owner's clock setting doesn't change.
const recurrence = makeFormat(defaultFormatSettings)
const scheduleColumn: Column<Schedule> = {
  id: "schedule",
  label: "Schedule",
  value: (row) => scheduleRule(row, recurrence)
}

/**
 * The schedule list.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const scheduleList: Listing<Schedule> = {
  // The recurrence sits where the shared columns list it, after the modes.
  columns: sharedColumns.flatMap((column) => column.id === "checked" ? [scheduleColumn, column] : [column]),
  name: executionName,
  link: opens("schedules"),
  empty: {
    artwork: IllustrationSchedules,
    guidance: "Recurring and one-time jobs appear when an app registers a schedule."
  }
}

/**
 * The workflow list.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const workflowList: Listing<typeof Job.Type> = {
  columns: sharedColumns,
  name: executionName,
  link: (job, href) => href("workflows", workflowKey(job)),
  empty: {
    artwork: IllustrationWorkflows,
    guidance: "Installed apps register workflows when they start.",
    action: { label: "Add an app", page: "applications" }
  }
}

/**
 * The run record view.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const runRecord: RecordView<Run> = {
  name: executionName,
  layout: "execution",
  alert: true,
  failure: runFailure,
  properties: false,
  History: RunHistory
}

/**
 * The schedule record view.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const scheduleRecord: RecordView<Schedule> = {
  name: executionName,
  layout: "execution",
  properties: false,
  History: ScheduledRuns
}

/**
 * The workflow record view.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const workflowRecord: RecordView<typeof Job.Type> = {
  name: executionName,
  layout: "execution",
  properties: false
}

/**
 * The event record view.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const eventRecord: RecordView<Event> = { name: executionName }
