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

import { field, standardColumns } from "../../../components/columns.tsx"
import { statusLabel } from "../../../components/Status.tsx"
import type { Column } from "../../../lib/collection.ts"
import { type DisplayRecord, title } from "../../../lib/displayRecord.ts"
import { humanize } from "../../../lib/humanize.ts"
import { type Listing, opens, type RecordView } from "../../../lib/listing.ts"
import { ApprovalDetails, ApprovalFacts } from "../components/ApprovalRecord.tsx"
import { EventDeliveries, EventDetails, EventFacts } from "../components/EventRecord.tsx"
import { RunHistory, ScheduledRuns } from "../components/RunHistory.tsx"
import { RunDetails, RunFacts } from "../components/RunRecord.tsx"
import { ScheduleDetails, ScheduleFacts } from "../components/ScheduleRecord.tsx"
import { WorkflowDetails, WorkflowFacts } from "../components/WorkflowRecord.tsx"
import type { Approval } from "./approval.ts"
import type { Event } from "./event.ts"
import { executionName } from "./recordName.ts"
import { recurrence } from "./recurrence.ts"
import type { Run } from "./run.ts"
import { runFailure } from "./runFailure.ts"
import { unfinished } from "./runStatus.ts"
import type { Schedule } from "./schedule.ts"
import { workflowKey } from "./workflow.ts"

// Every list on these pages starts with the status, then the app, so the same fact sits in the same place.
const leading: ReadonlyArray<Column<DisplayRecord>> = standardColumns<DisplayRecord>(["status", "app"])

const took: Column<Run> = {
  id: "took",
  label: "Took",
  group: false,
  value: (run) => unfinished(run.status) ? "" : run.updated - run.created,
  format: (value, format) => typeof value === "number" ? format.duration(value) : value
}

/**
 * The run list.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const runList: Listing<Run> = {
  columns: [
    ...leading,
    field("created", "Started"),
    took,
    ...standardColumns<DisplayRecord>(["progress", "version", "updated"])
  ],
  name: executionName,
  hidden: ["version", "updated"],
  keywords: (run) => [statusLabel(run.status)],
  link: opens("runs"),
  empty: {
    artwork: IllustrationWorkflows,
    guidance: "Every time an app does work in the background, it shows here."
  }
}

/**
 * The queue list.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const queueList: Listing<Run> = {
  ...runList,
  empty: {
    artwork: IllustrationQueue,
    title: "Nothing is waiting",
    guidance: "Work that is running or waiting for its turn shows here."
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
  columns: [
    ...standardColumns<DisplayRecord>(["app"]),
    field("resource", "About", { format: (value) => humanize(String(value)) }),
    field("occurred", "Happened"),
    ...standardColumns<DisplayRecord>(["version", "revision", "trace", "resourceId", "correlation", "causation"])
  ],
  title: eventTitle,
  heading: "Event",
  hidden: ["version", "revision", "resourceId", "correlation", "causation"],
  link: opens("events"),
  empty: {
    artwork: IllustrationEvents,
    title: "No events yet",
    guidance: "Apps send an event when something changes, such as a new file or entry."
  }
}

/**
 * The approval list.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const approvalList: Listing<Approval> = {
  columns: [...leading, field("expires", "Answer by")],
  name: executionName,
  heading: "Request",
  link: opens("approvals"),
  empty: {
    artwork: IllustrationPermissions,
    title: "Nothing needs your approval",
    guidance: "When an app has to ask you first, the request shows here."
  }
}

// Filters and groups compare this text, so it stays the same on either clock. The cell uses the owner's clock.
const recurrenceText = makeFormat(defaultFormatSettings)

/**
 * The schedule list.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const scheduleList: Listing<Schedule> = {
  columns: [
    ...leading,
    {
      id: "schedule",
      label: "Repeats",
      value: (row) => recurrence(row, recurrenceText),
      format: (_, format, row) => recurrence(row, format)
    },
    { ...field("nextAt", "Next run"), value: (row) => row.paused || row.nextAt === null ? "" : Number(row.nextAt) }
  ],
  name: executionName,
  link: opens("schedules"),
  empty: {
    artwork: IllustrationSchedules,
    guidance: "Apps add the jobs they repeat, such as a nightly backup."
  }
}

/**
 * The workflow list.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const workflowList: Listing<typeof Job.Type> = {
  columns: [
    ...standardColumns<DisplayRecord>(["app"]),
    field("concurrency", "Runs at once"),
    field("attempts", "Tries"),
    field("timeout", "Time limit", {
      group: false,
      format: (value, format) => format.duration(Number(value))
    }),
    ...standardColumns<DisplayRecord>(["version", "scope", "group"])
  ],
  name: executionName,
  hidden: ["version", "scope", "group"],
  link: (job, href) => href("workflows", workflowKey(job)),
  empty: {
    artwork: IllustrationWorkflows,
    guidance: "Each app brings the jobs it can do in the background.",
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
  Facts: RunFacts,
  Details: RunDetails,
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
  Facts: ScheduleFacts,
  Details: ScheduleDetails,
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
  Facts: WorkflowFacts,
  Details: WorkflowDetails,
  properties: false
}

/**
 * The event record view.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const eventRecord: RecordView<Event> = {
  name: executionName,
  Facts: EventFacts,
  Details: EventDetails,
  properties: false,
  History: EventDeliveries
}

/**
 * The approval record view.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const approvalRecord: RecordView<Approval> = {
  name: executionName,
  Facts: ApprovalFacts,
  Details: ApprovalDetails,
  properties: false
}
