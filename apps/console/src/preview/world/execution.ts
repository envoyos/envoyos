/**
 * The execution slice: runs, jobs, worker policies, approvals, schedules, events and their deliveries, and the
 * automation rules. Every record names an app from the cast by installation id, so a run, its event and its schedule
 * agree. `heavy` generates its history from `cast.execution` instead of writing it out.
 *
 * Reads that production derives from other tables (a run's attempts, progress and journal, a policy's dispatch
 * counters, a subscriber's backlog) are derived here too, so an action changes one record and every view follows.
 * @stability unstable
 * @since 0.0.1
 */
import { InstallationId, RunId } from "@envoyos/sdk/Identifiers"

import type { Cast, CastApp } from "../cast.ts"
import { previewId } from "../ids.ts"
import type { Served } from "../served.ts"
import { automationInventory } from "./automations.ts"
import { deliveryJob } from "./links.ts"

/**
 * A run, as `execution.inspect` serves it.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Run = Served<"execution", "inspect">

/**
 * A run's status.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type RunStatus = Run["status"]

/**
 * A worker policy without its dispatch counters, which `dispatchOf` derives from the runs.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Policy = Omit<Served<"execution", "policies">[number], "dispatch">

/**
 * An approval, as `execution.approval` serves it.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Approval = Served<"execution", "approval">

/**
 * A schedule, as `schedules.list` serves it.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Schedule = Served<"schedules", "list">[number]

/**
 * An event, as `events.inspect` serves it.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Event = Served<"events", "inspect">

/**
 * One subscriber's delivery of one event.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Delivery = Served<"events", "deliveries">[number]

/**
 * A subscriber's policy, without the counters `subscribersOf` derives from the deliveries.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Subscriber {
  readonly id: string
  readonly mode: "active" | "paused" | "draining"
  readonly capacity: number
  readonly retries: number
}

/**
 * The execution slice. Lists are newest first.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ExecutionSlice {
  readonly runs: ReadonlyArray<Run>
  readonly jobs: ReadonlyArray<Job>
  readonly policies: ReadonlyArray<Policy>
  readonly approvals: ReadonlyArray<Approval>
  readonly schedules: ReadonlyArray<Schedule>
  readonly events: ReadonlyArray<Event>
  readonly deliveries: ReadonlyArray<Delivery>
  readonly subscribers: ReadonlyArray<Subscriber>
  readonly decisions: ReadonlyArray<Served<"events", "audit">[number]>
  readonly automations: Served<"events", "rules">
  /** The retry each `run:key` pair made, so a repeated key returns the same run. */
  readonly retries: Readonly<Record<string, string>>
}

const second = 1_000
const minute = 60_000
const hour = 3_600_000

// Each app's registered jobs. The first ones get schedules.
const jobNames: Readonly<Record<string, ReadonlyArray<string>>> = {
  tide: ["tide.mail.sync", "tide.people.stats", "tide.tags.nightly", "tide.alerts.brief"],
  drive: ["drive.thumbnails", "drive.checksums", "drive.scan"],
  photos: ["photos.index", "photos.faces"],
  journal: ["journal.digest"],
  library: ["library.import"]
}

type Job = Served<"execution", "jobs">[number]

const coreJob = (
  name: string,
  scope: string,
  group: string,
  concurrency: number,
  priority = 2,
  timeout = hour
): Job => ({
  app: "system",
  name,
  scope,
  version: 1,
  group,
  concurrency,
  timeout,
  priority,
  attempts: 3
})

// Core's own jobs, which the server lists before every app's.
const coreJobs = [
  coreJob("search.repair", "system", "search", 1, 0),
  coreJob("report.generate", "app", "reports", 2),
  coreJob("image.checksum", "app", "paired", 4, 2, 24 * hour),
  coreJob("demo.echo", "app", "demo", 2)
]

/**
 * The jobs `app` registers.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const jobsOf = (app: CastApp): ReadonlyArray<string> =>
  jobNames[app.slug] ?? [app.slug + ".sync", app.slug + ".report"]

const failures = [
  "The Google authorization expired. Reconnect the account in Tide before retrying.",
  "The worker stopped responding before the step finished.",
  "The provider answered 503 three times. Try again later."
]

// The first runs show one of each state a reviewer looks for. Later ones are mostly completed.
const seeded: ReadonlyArray<RunStatus> = [
  "running",
  "failed",
  "completed",
  "waiting_approval",
  "reconciling",
  "queued",
  "waiting_capacity"
]

const statusAt = (index: number): RunStatus =>
  seeded[index] ??
    (index % 401 === 0
      ? "waiting_approval"
      : index % 97 === 0
      ? "timed_out"
      : index % 53 === 0
      ? "cancelled"
      : index % 29 === 0
      ? "failed"
      : "completed")

/**
 * Whether a run in `status` has stopped for good.
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const finished = (status: RunStatus) =>
  status === "completed" || status === "failed" || status === "cancelled" || status === "timed_out"

/**
 * How far a run in `status` has got, in percent.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const progressOf = (status: RunStatus): number =>
  status === "completed"
    ? 100
    : status === "running"
    ? 64
    : status === "reconciling"
    ? 66
    : status === "failed" || status === "timed_out" || status === "cancelled"
    ? 40
    : status.startsWith("waiting")
    ? 30
    : 0

/**
 * A run of `job` in `app`, created at `created`, in `status`. The panel and the write handlers build new runs with it
 * too, so every run has the same shape.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const makeRun = (options: {
  readonly id: string
  readonly app: string
  readonly job: string
  readonly status: RunStatus
  readonly created: number
  readonly now: number
  readonly failure?: string | undefined
  readonly parent?: string | null | undefined
  readonly journaled?: boolean | undefined
  readonly caller?: CastApp | undefined
}): Run => {
  const { status, created, now } = options
  const done = finished(status)

  return {
    id: RunId.make(options.id),
    app: options.app,
    job: options.job,
    version: 1,
    status,
    journaled: options.journaled ?? status === "reconciling",
    created,
    updated: done ? Math.min(now, created + 40 * second) : Math.max(created, now - 20 * second),
    deadline: created + hour,
    due: created,
    priority: 2,
    generation: 1,
    progress: progressOf(status),
    sequence: done ? 3 : 2,
    failures: status === "failed" || status === "timed_out" ? 1 : 0,
    failure: status === "failed"
      ? options.failure ?? failures[1]
      : status === "timed_out"
      ? "The run passed its deadline."
      : null,
    output: status === "completed" ? { ok: true } : null,
    parent: options.parent ? RunId.make(options.parent) : null,
    ...(options.caller && {
      caller: {
        installation: InstallationId.make(options.caller.id),
        app: options.caller.slug,
        name: options.caller.name
      }
    })
  }
}

// Journal receives Tide's person updates. Three deliveries completed and the newest failed, so its app page offers a
// retry.
const subscriptionRunsOf = (apps: ReadonlyArray<CastApp>, now: number): ReadonlyArray<Run> => {
  const journal = apps.find((app) => app.slug === "journal")
  if (!journal || !apps.some((app) => app.slug === "tide")) return []

  return Array.from({ length: 4 }, (_, index) =>
    makeRun({
      id: previewId("run", 90_000 + index),
      app: journal.id,
      job: deliveryJob(journal.slug, "person.updated"),
      status: index === 0 ? "failed" : "completed",
      created: now - (index * 45 + 15) * minute,
      now,
      failure: "The job failed. Check the app's logs."
    }))
}

const runsOf = (cast: Cast, now: number): ReadonlyArray<Run> => {
  const apps = cast.platform.apps.filter((app) => app.status === "active")
  if (apps.length === 0) return []

  return [
    ...Array.from({ length: cast.execution.runs }, (_, index) => {
      const app = apps[index % apps.length]
      const names = jobsOf(app)

      return makeRun({
        id: previewId("run", index),
        app: app.id,
        job: names[Math.floor(index / apps.length) % names.length],
        status: statusAt(index),
        created: now - (index * 4 + 2) * minute,
        now,
        failure: failures[index % failures.length],
        journaled: index % 5 === 4,
        // Every sixth run was called by the next app, as a provided operation would be.
        ...(index % 6 === 1 && apps.length > 1 && { caller: apps[(index + 1) % apps.length] })
      })
    }),
    ...subscriptionRunsOf(apps, now)
  ]
}

/**
 * The approval a run waiting for one asks for.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const makeApproval = (id: string, run: Run, expires: number): Approval => ({
  id,
  run: run.id,
  app: run.app,
  job: run.job,
  binding: null,
  target: null,
  digest: "sha256:" + run.id.replaceAll("-", ""),
  expires,
  decision: null
})

const approvalsOf = (runs: ReadonlyArray<Run>, now: number): ReadonlyArray<Approval> => {
  const waiting = runs.filter((run) => run.status === "waiting_approval")
  // Two settled decisions show the history beside the pending ones, once a household has some runs.
  const settled = runs.filter((run) => run.status === "completed").slice(0, waiting.length > 0 ? 2 : 0)

  return [
    ...waiting.map((run, index) => makeApproval(previewId("approval", index), run, now + 30 * minute)),
    ...settled.map((run, index) => ({
      ...makeApproval(previewId("approval", 10_000 + index), run, run.created + 30 * minute),
      decision: index === 0 ? "approved" : "rejected"
    }))
  ]
}

const policiesOf = (cast: Cast): ReadonlyArray<Policy> =>
  cast.platform.apps.map((app, index) => ({
    app: app.id,
    name: app.name,
    state: index === 2 ? "draining" : "active",
    revision: 1,
    concurrency: app.slug === "tide" ? 4 : 2,
    capacity: app.slug === "tide" ? 1000 : 500,
    startMinute: index === 2 ? 540 : 0,
    endMinute: index === 2 ? 1020 : 1440,
    timezone: index === 2 ? "Asia/Kolkata" : "UTC"
  }))

/**
 * The dispatch counters of `app`'s worker policy, from its runs.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const dispatchOf = (
  slice: ExecutionSlice,
  policy: Policy,
  now: number
): Served<"execution", "policies">[number]["dispatch"] => {
  const runs = slice.runs.filter((run) => run.app === policy.app)
  const active = runs.filter((run) => run.status === "running").length
  const waiting = runs.filter((run) => run.status === "queued" || run.status === "waiting_capacity")
  const oldest = waiting.reduce((first, run) => Math.min(first, run.created), now)
  const reason = policy.state !== "active"
    ? policy.state
    : waiting.some((run) => run.status === "waiting_capacity")
    ? "capacity"
    : runs.some((run) => run.status === "waiting_approval")
    ? "approval"
    : active > 0
    ? "running"
    : waiting.length > 0
    ? "queued"
    : "idle"

  return { active, queued: waiting.length, oldestSeconds: Math.round((now - oldest) / second), reason }
}

const schedulesOf = (cast: Cast, now: number): ReadonlyArray<Schedule> =>
  cast.platform.apps.flatMap((app, appIndex) =>
    jobsOf(app).slice(1, 3).map((job, index): Schedule => {
      const at = appIndex * 2 + index
      const interval = index === 0

      return {
        id: previewId("schedule", at),
        app: app.id,
        job,
        input: {},
        rule: interval
          ? { kind: "interval", everyMs: 15 * minute * (appIndex + 1) }
          : { kind: "cron", expression: "0 2 * * *", timezone: "Asia/Kolkata" },
        revision: 1,
        misfire: "catch_up_once",
        catchUpLimit: 1,
        allowOverlap: false,
        paused: at === 3,
        deleted: false,
        retrySafe: interval,
        declared: true,
        expiresAfterMs: null,
        lastSkippedAt: at === 0 ? now - 15 * minute : null,
        skipReason: at === 0 ? "Previous run active" : null,
        nextAt: at === 3 ? null : now + (8 + at * 11) * minute
      }
    })
  )

// The server's event consumers, by the ids it registers them under.
const subscriberIds = ["live", "search", "webhooks", "inbox", "apps"] as const

// The events an app publishes, by slug. Platform events come from the system app.
const eventNames: Readonly<Record<string, ReadonlyArray<readonly [string, string]>>> = {
  tide: [["tide.message.received", "message"], ["tide.person.updated", "person"]],
  drive: [["storage.object.created", "file"], ["storage.upload.completed", "upload"]],
  photos: [["storage.object.updated", "file"]],
  journal: [["journal.entry.created", "entry"]]
}

const eventsOf = (cast: Cast, runs: ReadonlyArray<Run>, now: number): ReadonlyArray<Event> => {
  const apps = cast.platform.apps
  if (apps.length === 0) return []

  return Array.from({ length: cast.execution.events }, (_, index): Event => {
    const run = runs[index % Math.max(runs.length, 1)]
    // Every third event is the platform's own record of a run; the rest come from the apps.
    const platform = index % 3 === 0 && run !== undefined
    const app = apps[index % apps.length]
    const own = eventNames[app.slug] ?? [[app.slug + ".item.updated", "item"] as const]
    const [name, resource] = platform
      ? [finished(run.status) ? "workflow.run." + run.status : "workflow.run.started", "run"]
      : own[index % own.length]
    const resourceId = platform ? run.id : previewId("resource", index)
    const id = previewId("event", index)

    return {
      id,
      app: platform ? "system" : app.id,
      resource,
      resourceId,
      revision: 1 + (index % 4),
      occurred: now - (index * 13 + 1) * minute,
      trace: id.replaceAll("-", ""),
      correlation: previewId("event", 1_000_000 + Math.floor(index / 3)),
      causation: index % 3 === 0 ? null : previewId("event", index - 1),
      version: 1,
      name,
      payload: { id: resourceId }
    }
  })
}

// Which subscribers receive an event, and how the first deliveries went.
const deliveriesOf = (events: ReadonlyArray<Event>): ReadonlyArray<Delivery> =>
  events.flatMap((event, index) => {
    const subscribers = event.resource === "file" || event.resource === "upload"
      ? ["search", "webhooks"]
      : event.resource === "run"
      ? ["webhooks", "inbox"]
      : ["webhooks"]

    return subscribers.map((subscriber, position): Delivery => {
      const at = index * 2 + position
      const state = at === 1 ? "failed" : at === 5 ? "retry" : at === 9 ? "quarantined" : "completed"

      return {
        event: event.id,
        subscriber,
        state,
        generation: 1,
        failures: state === "completed" ? 0 : state === "retry" ? 2 : 5,
        due: event.occurred + (state === "retry" ? 15 * minute : 0),
        error: state === "completed" ? null : "The subscriber answered 500 Internal Server Error."
      }
    })
  })

/**
 * Each subscriber with its backlog, from the deliveries.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const subscribersOf = (slice: ExecutionSlice): Served<"events", "subscribers"> =>
  slice.subscribers.map((subscriber) => {
    const own = slice.deliveries.filter((delivery) => delivery.subscriber === subscriber.id)

    return {
      ...subscriber,
      active: own.filter((delivery) => delivery.state === "claimed").length,
      backlog: own.filter((delivery) => delivery.state === "pending" || delivery.state === "retry").length,
      attention:
        own.filter((delivery) =>
          delivery.state === "failed" || delivery.state === "quarantined" || delivery.state === "unknown"
        ).length
    }
  })

/**
 * A run's journal, or `undefined` for a run that keeps none. An uncertain last step waits for the owner when the run
 * is reconciling.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const journalOf = (run: Run): Served<"execution", "journal"> | undefined => {
  if (!run.journaled) return undefined

  const uncertain = run.status === "reconciling"
  const step = { mode: "safe" as const, state: "completed" as const, attempts: 1, due: null }
  const last = uncertain
    ? "uncertain"
    : run.status === "completed"
    ? "completed"
    : run.status === "cancelled"
    ? "cancelled"
    : finished(run.status)
    ? "retryable"
    : "started"

  return {
    generation: run.generation,
    status: run.status,
    journaled: true,
    nextRetry: null,
    canResume: uncertain,
    canCancel: uncertain,
    steps: [
      { ...step, name: "collect", updated: run.created },
      { ...step, name: "render", updated: run.created + second },
      { ...step, mode: "external", name: "deliver", state: last, updated: run.updated }
    ]
  }
}

/**
 * A run's attempts, one per generation.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const attemptsOf = (run: Run): Served<"execution", "attempts"> =>
  Array.from({ length: run.generation }, (_, index) => {
    const last = index === run.generation - 1

    return {
      run: run.id,
      generation: index + 1,
      machine: "vps-primary",
      started: run.created + index * minute + second,
      finished: last && !finished(run.status) ? null : run.updated,
      outcome: last ? (finished(run.status) ? run.status : null) : "failed"
    }
  })

/**
 * A run's progress events: submitted, started, then its last state once it settles.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const runProgressOf = (run: Run): Served<"execution", "progress"> => [
  {
    run: run.id,
    sequence: 1,
    at: run.created,
    state: "queued",
    detail: "Submitted",
    actor: "console",
    progress: 0
  },
  ...(run.status === "queued" ? [] : [{
    run: run.id,
    sequence: 2,
    at: run.created + second,
    state: run.status === "waiting_capacity" ? "waiting_capacity" as const : "running" as const,
    detail: run.status === "waiting_capacity" ? "Waiting for a free worker" : "Started on vps-primary",
    actor: "worker",
    progress: 10
  }]),
  ...(finished(run.status) || run.status === "reconciling" || run.status === "waiting_approval"
    ? [{
      run: run.id,
      sequence: 3,
      at: run.updated,
      state: run.status,
      detail: run.failure ?? (run.status === "completed" ? "Finished" : "Updated"),
      actor: "worker",
      progress: run.progress
    }]
    : [])
]

/**
 * Build the execution slice from the cast and the tab's `now`.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const execution = (cast: Cast, now: number): ExecutionSlice => {
  const runs = runsOf(cast, now)
  const events = eventsOf(cast, runs, now)

  return {
    runs,
    jobs: [
      ...coreJobs,
      ...cast.platform.apps.filter((app) => app.status === "active").flatMap((app) =>
        // An installed job carries its installation id, as its runs do, and its group is the app's slug.
        jobsOf(app).map((name, index) => ({
          app: app.id,
          name,
          scope: "app",
          version: 1,
          group: app.slug,
          concurrency: index === 0 ? 3 : 1,
          attempts: 5,
          timeout: 10 * minute,
          priority: 2
        }))
      )
    ],
    policies: policiesOf(cast),
    approvals: approvalsOf(runs, now),
    schedules: schedulesOf(cast, now),
    events,
    deliveries: deliveriesOf(events),
    subscribers: cast.platform.apps.length === 0 ? [] : subscriberIds.map((id) => ({
      id,
      mode: "active",
      capacity: 8,
      retries: 5
    })),
    decisions: [],
    automations: automationInventory(cast, now),
    retries: {}
  }
}
