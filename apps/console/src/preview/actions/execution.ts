/**
 * The execution domain's actions: pure transitions over runs, approvals, worker queues, schedules, events and
 * automation rules, named `execution.<verb>`. Write handlers and the panel use the same ones, so both replay after a
 * reload. Each announces the live event production sends, so the screens' `liveKeys` refresh.
 * @stability unstable
 * @since 0.0.1
 */
import * as Store from "@envoyos/preview/Store"
import type { Change as RuleChange, ChangeResult } from "@envoyos/protocol/Automation"
import { Conflict, Forbidden, Missing } from "@envoyos/sdk/Errors"
import { Result } from "effect"

import { previewId } from "../ids.ts"
import type { Served } from "../served.ts"
import { approvalRequested, runFailed } from "../world/activity.ts"
import {
  type Delivery,
  type ExecutionSlice,
  finished,
  makeApproval,
  makeRun,
  type Policy,
  progressOf,
  type Run,
  type RunStatus,
  type Schedule
} from "../world/execution.ts"
import type { World } from "../world/World.ts"
import { find, replace } from "./records.ts"

const minute = 60_000

const withExecution = (world: World, change: Partial<ExecutionSlice>): World => ({
  ...world,
  execution: { ...world.execution, ...change }
})

const eventNames: Partial<Record<RunStatus, string>> = {
  running: "workflow.run.started",
  completed: "workflow.run.completed",
  failed: "workflow.run.failed",
  cancelled: "workflow.run.cancelled",
  timed_out: "workflow.run.timed_out"
}

const runEvent = (run: Run): Store.Event => ({
  resource: "run",
  id: run.id,
  name: eventNames[run.status] ?? "workflow.run.updated"
})

// A new run's id: the slice only grows, so its length never names an existing run.
const nextRunId = (world: World) => previewId("run", world.execution.runs.length + 1_000_000)

const setRun = (world: World, run: Run): World =>
  withExecution(world, { runs: replace(world.execution.runs, (each) => each.id === run.id, () => run) })

const settle = (run: Run, status: RunStatus, now: number, failure?: string): Run => ({
  ...run,
  status,
  updated: now,
  progress: progressOf(status),
  failure: status === "failed" ? failure ?? "The worker stopped responding before the step finished." : null,
  failures: status === "failed" || status === "timed_out" ? run.failures + 1 : run.failures,
  output: status === "completed" ? { ok: true } : null,
  sequence: run.sequence + 1
})

/**
 * Put a run into any state: fail it, park it on capacity, start it or finish it. A failure also lands in the inbox,
 * as production's `workflow.run.failed` does.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const setRunStatus = Store.defineAction(
  "execution.setRun",
  (world: World, id: string, status: RunStatus) =>
    Result.flatMap(find(world.execution.runs, (run) => run.id === id), (run) => {
      const next = settle(run, status, world.now)
      const updated = setRun(world, next)

      if (status !== "failed") return Store.change(updated, runEvent(next))

      const slug = world.cast.platform.apps.find((app) => app.id === run.app)?.slug ?? "system"
      const notification = {
        id: previewId("notification", 1_000_000 + world.activity.notifications.length),
        content: runFailed(slug, run.id, next.failure),
        updated: world.now,
        count: 1,
        read: null
      }

      return Store.change(
        {
          ...updated,
          activity: { ...updated.activity, notifications: [notification, ...updated.activity.notifications] }
        },
        runEvent(next),
        { resource: "notification", id: notification.id, name: "notification.created" }
      )
    })
)

/**
 * Move a run one step on: a queued run starts, a running one gains 20 percent and completes at 100. This is the
 * "run progressing" live event the Runs screen follows.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const advanceRun = Store.defineAction(
  "execution.advance",
  (world: World, id: string) =>
    Result.flatMap(find(world.execution.runs, (run) => run.id === id), (run) => {
      if (finished(run.status)) return Result.fail(new Conflict({}))
      if (run.status !== "running") {
        return Store.change(setRun(world, settle(run, "running", world.now)), runEvent({ ...run, status: "running" }))
      }

      const progress = Math.min(100, run.progress + 20)
      const next = progress === 100
        ? settle(run, "completed", world.now)
        : { ...run, progress, updated: world.now, sequence: run.sequence + 1 }

      return Store.change(setRun(world, next), runEvent(next))
    })
)

/**
 * Retry a run that failed, was cancelled or timed out: a new run of the same job, whose parent is the old one. A
 * journaled run reconciles instead. The same `key` returns the retry it already made, as production's replay key
 * does, so a double click makes one run. Console opens the new run.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const retryRun = Store.defineAction(
  "execution.retry",
  (world: World, id: string, key: string) =>
    Result.flatMap(find(world.execution.runs, (run) => run.id === id), (run) => {
      if (run.journaled || !finished(run.status) || run.status === "completed") return Result.fail(new Conflict({}))
      if (world.execution.retries[id + ":" + key]) return Store.change(world)

      const retry = makeRun({
        id: nextRunId(world),
        app: run.app,
        job: run.job,
        status: "queued",
        created: world.now,
        now: world.now,
        parent: run.id,
        journaled: run.journaled
      })

      return Store.change(
        withExecution(world, {
          runs: [retry, ...world.execution.runs],
          retries: { ...world.execution.retries, [id + ":" + key]: retry.id }
        }),
        { resource: "run", id: retry.id, name: "workflow.run.created" }
      )
    })
)

/**
 * Cancel a run. A finished or cancelling run comes back unchanged, a running one asks its worker to stop and shows
 * `cancelling`, and a reconciling one must be resolved first, so it fails `Conflict`. Any other run is cancelled.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const cancelRun = Store.defineAction(
  "execution.cancel",
  (world: World, id: string) =>
    Result.flatMap(find(world.execution.runs, (run) => run.id === id), (run) => {
      if (finished(run.status) || run.status === "cancelling") return Store.change(world)
      if (run.status === "reconciling") return Result.fail(new Conflict({}))

      const next = run.status === "running"
        ? { ...run, status: "cancelling" as const, updated: world.now, sequence: run.sequence + 1 }
        : settle(run, "cancelled", world.now)

      return Store.change(setRun(world, next), runEvent(next))
    })
)

/**
 * Resolve a reconciling run's uncertain step for the generation the owner reviewed: replay it from the journal
 * (`retry`), give up (`cancel`), or confirm it happened (`confirm`).
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const resolveJournal = Store.defineAction(
  "execution.resolveJournal",
  (world: World, id: string, generation: number, decision: "retry" | "cancel" | "confirm") =>
    Result.flatMap(find(world.execution.runs, (run) => run.id === id), (run) => {
      if (!run.journaled || run.status !== "reconciling" || run.generation !== generation) {
        return Result.fail(new Conflict({}))
      }

      const next = decision === "retry"
        ? { ...settle(run, "queued", world.now), generation: run.generation + 1 }
        : settle(run, decision === "cancel" ? "cancelled" : "completed", world.now)

      return Store.change(setRun(world, next), runEvent(next))
    })
)

/**
 * Send a run its signal for the generation the owner saw. `continue` resumes a run waiting for a signal. `confirmed`
 * and `absent` settle a reconciling run's uncertain outcome: `confirmed` completes it, and `absent` sends it again
 * with the next generation, cancels it when the owner had asked to, or times it out past its deadline.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const signalRun = Store.defineAction(
  "execution.signal",
  (world: World, id: string, generation: number, kind: "continue" | "confirmed" | "absent") =>
    Result.flatMap(find(world.execution.runs, (run) => run.id === id), (run) => {
      const waiting = kind === "continue" ? "waiting_signal" : "reconciling"
      if (run.status !== waiting || run.generation !== generation) return Result.fail(new Conflict({}))

      const next: Run = kind === "confirmed"
        ? { ...settle(run, "completed", world.now), output: { confirmed: true } }
        : kind === "absent" && run.failure === "CancelRequested"
        ? settle(run, "cancelled", world.now)
        : kind === "absent" && world.now >= run.deadline
        ? settle(run, "timed_out", world.now)
        : { ...settle(run, "queued", world.now), generation: run.generation + 1 }

      return Store.change(setRun(world, next), runEvent(next))
    })
)

type Outcome = Result.Result<Store.Change<World>, Conflict | Forbidden | Missing>

// As production: a digest other than the reviewed one is `Forbidden`, the same decision again succeeds unchanged, and
// a settled, expired or no longer waiting approval is a `Conflict`.
const decide = (world: World, id: string, digest: string, decision: "approved" | "rejected"): Outcome =>
  Result.flatMap(
    find(world.execution.approvals, (approval) => approval.id === id),
    (approval): Outcome =>
      Result.flatMap(find(world.execution.runs, (run) => run.id === approval.run), (run): Outcome => {
        if (approval.digest !== digest) return Result.fail(new Forbidden({}))
        if (approval.decision === decision) return Store.change(world)
        if (approval.decision !== null || run.status !== "waiting_approval" || approval.expires <= world.now) {
          return Result.fail(new Conflict({}))
        }

        const next = decision === "approved"
          ? { ...settle(run, "queued", world.now), generation: run.generation + 1 }
          : { ...settle(run, "cancelled", world.now), failure: "Rejected" }

        return Store.change(
          withExecution(setRun(world, next), {
            approvals: replace(world.execution.approvals, (each) => each.id === id, () => ({ ...approval, decision }))
          }),
          { resource: "approval", id, name: "workflow.approval.resolved" },
          runEvent(next)
        )
      })
  )

/**
 * Approve a waiting run with the digest the owner reviewed. Another digest fails `Forbidden`, and a settled, expired
 * or no longer waiting approval fails `Conflict`.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const approveRun = Store.defineAction(
  "execution.approve",
  (world: World, id: string, digest: string) => decide(world, id, digest, "approved")
)

/**
 * Reject a waiting run with the digest the owner reviewed. The run is cancelled.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const rejectRun = Store.defineAction(
  "execution.reject",
  (world: World, id: string, digest: string) => decide(world, id, digest, "rejected")
)

// The installation that registered `job`, which its group names by slug.
const appOfJob = (world: World, job: World["execution"]["jobs"][number]) =>
  world.cast.platform.apps.find((app) => app.slug === job.group)?.id ?? "system"

/**
 * A new run of the first app's first job asks for approval: the "approval arriving" live event, with its inbox
 * notification.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const requestApproval = Store.defineAction(
  "execution.requestApproval",
  (world: World) =>
    Result.flatMap(find(world.execution.jobs, () => true), (job) => {
      const run = makeRun({
        id: nextRunId(world),
        app: appOfJob(world, job),
        job: job.name,
        status: "waiting_approval",
        created: world.now,
        now: world.now
      })
      const approval = makeApproval(
        previewId("approval", 1_000_000 + world.execution.approvals.length),
        run,
        world.now + 30 * minute
      )
      const notification = {
        id: previewId("notification", 1_000_000 + world.activity.notifications.length),
        content: approvalRequested(job.group, approval.id, job.name),
        updated: world.now,
        count: 1,
        read: null
      }

      return Store.change(
        {
          ...withExecution(world, {
            runs: [run, ...world.execution.runs],
            approvals: [approval, ...world.execution.approvals]
          }),
          activity: { ...world.activity, notifications: [notification, ...world.activity.notifications] }
        },
        { resource: "run", id: run.id, name: "workflow.run.created" },
        { resource: "approval", id: approval.id, name: "workflow.approval.requested" },
        { resource: "notification", id: notification.id, name: "notification.created" }
      )
    })
)

const setPolicy = (world: World, app: string, change: (policy: Policy) => Result.Result<Policy, Conflict>) =>
  Result.flatMap(
    find(world.execution.policies, (policy) => policy.app === app),
    (policy) =>
      Result.flatMap(change(policy), (next) =>
        Store.change(
          withExecution(world, { policies: replace(world.execution.policies, (each) => each.app === app, () => next) })
        ))
  )

/**
 * Save an app's worker policy. A stale revision fails `Conflict`.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const changePolicy = Store.defineAction(
  "execution.policy",
  (world: World, app: string, change: Omit<Served<"execution", "policy">, "app">) =>
    setPolicy(world, app, (policy) =>
      policy.revision !== change.revision
        ? Result.fail(new Conflict({}))
        : Result.succeed({ ...policy, ...change, revision: policy.revision + 1 }))
)

/**
 * Drain an app's queue: running work finishes, nothing new starts. `resume` sets it active again.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const drainQueue = Store.defineAction(
  "execution.drain",
  (world: World, app: string, state: "draining" | "active") =>
    setPolicy(world, app, (policy) => Result.succeed({ ...policy, state, revision: policy.revision + 1 }))
)

/**
 * Back an app's queue up with 25 runs waiting for capacity, or let the backlog finish.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const backUpQueue = Store.defineAction(
  "execution.backUp",
  (world: World, app: string, backedUp: boolean) =>
    Result.flatMap(find(world.execution.jobs, (job) => appOfJob(world, job) === app), (job) => {
      if (!backedUp) {
        const runs = replace(
          world.execution.runs,
          (run) => run.app === app && (run.status === "waiting_capacity" || run.status === "queued"),
          (run) => settle(run, "completed", world.now)
        )

        return Store.change(withExecution(world, { runs }), { resource: "run", id: app, name: "workflow.run.updated" })
      }

      const backlog = Array.from({ length: 25 }, (_, index) =>
        makeRun({
          id: previewId("run", world.execution.runs.length + 1_000_000 + index),
          app,
          job: job.name,
          status: "waiting_capacity",
          created: world.now - (25 - index) * minute,
          now: world.now
        }))

      return Store.change(
        withExecution(world, { runs: [...backlog.reverse(), ...world.execution.runs] }),
        { resource: "run", id: backlog[0].id, name: "workflow.run.created" }
      )
    })
)

const setSchedule = (world: World, id: string, revision: number | null, change: (schedule: Schedule) => Schedule) =>
  Result.flatMap(find(world.execution.schedules, (schedule) => schedule.id === id && !schedule.deleted), (schedule) => {
    if (revision !== null && schedule.revision !== revision) return Result.fail(new Conflict({}))

    const next = { ...change(schedule), revision: schedule.revision + 1 }

    return Store.change(
      withExecution(world, { schedules: replace(world.execution.schedules, (each) => each.id === id, () => next) })
    )
  })

/**
 * Pause or resume a schedule at the revision the owner saw.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const pauseSchedule = Store.defineAction(
  "execution.pauseSchedule",
  (world: World, id: string, revision: number, paused: boolean) =>
    setSchedule(world, id, revision, (schedule) => ({
      ...schedule,
      paused,
      nextAt: paused ? null : world.now + 15 * minute
    }))
)

/**
 * Delete a schedule at the revision the owner saw.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const removeSchedule = Store.defineAction(
  "execution.removeSchedule",
  (world: World, id: string, revision: number) =>
    setSchedule(world, id, revision, (schedule) => ({ ...schedule, deleted: true, nextAt: null }))
)

/**
 * The schedule's last occurrence was skipped because the previous run was still active.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const skipSchedule = Store.defineAction(
  "execution.skipSchedule",
  (world: World, id: string) =>
    setSchedule(world, id, null, (schedule) => ({
      ...schedule,
      lastSkippedAt: world.now,
      skipReason: "Previous run active"
    }))
)

/**
 * A schedule's definition as `schedules.create` and `schedules.update` take it.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type ScheduleDefinition = Pick<Schedule, "app" | "job" | "input" | "rule"> & {
  readonly misfire?: Schedule["misfire"]
  readonly catchUpLimit?: number
  readonly allowOverlap?: boolean
  readonly expiresAfterMs?: number
}

const firstAt = (rule: Schedule["rule"], now: number) =>
  rule.kind === "interval" ? now + rule.everyMs : rule.kind === "once" ? rule.at : now + 60 * minute

/**
 * Create a schedule, or update one at the revision the owner saw.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const saveSchedule = Store.defineAction(
  "execution.saveSchedule",
  (world: World, id: string | null, revision: number, definition: ScheduleDefinition) => {
    const fields = {
      ...definition,
      misfire: definition.misfire ?? "skip",
      catchUpLimit: definition.catchUpLimit ?? 1,
      allowOverlap: definition.allowOverlap ?? false,
      expiresAfterMs: definition.expiresAfterMs ?? null,
      nextAt: firstAt(definition.rule, world.now)
    }
    if (id !== null) return setSchedule(world, id, revision, (schedule) => ({ ...schedule, ...fields }))

    const schedule: Schedule = {
      ...fields,
      id: previewId("schedule", 1_000_000 + world.execution.schedules.length),
      revision: 1,
      paused: false,
      deleted: false,
      declared: false,
      lastSkippedAt: null,
      skipReason: null
    }

    return Store.change(withExecution(world, { schedules: [...world.execution.schedules, schedule] }))
  }
)

/**
 * Run a schedule now: a queued run of its job.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const triggerSchedule = Store.defineAction(
  "execution.triggerSchedule",
  (world: World, id: string) =>
    Result.flatMap(
      find(world.execution.schedules, (schedule) => schedule.id === id && !schedule.deleted),
      (schedule) => {
        const run = makeRun({
          id: nextRunId(world),
          app: schedule.app,
          job: schedule.job,
          status: "queued",
          created: world.now,
          now: world.now
        })

        return Store.change(
          withExecution(world, { runs: [run, ...world.execution.runs] }),
          { resource: "run", id: run.id, name: "workflow.run.created" }
        )
      }
    )
)

const replayable = (delivery: Delivery, subscriber: string | null) =>
  (subscriber === null || delivery.subscriber === subscriber) &&
  (delivery.state === "failed" || delivery.state === "quarantined")

/**
 * Replay an event's failed deliveries, or one subscriber's, as the owner asked. Each goes back to `pending` at a new
 * generation, and the decision joins the event audit.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const replayEvent = Store.defineAction(
  "execution.replayEvent",
  (world: World, id: string, reason: string, subscriber: string | null) =>
    Result.flatMap(find(world.execution.events, (event) => event.id === id), (event) => {
      const targets = world.execution.deliveries.filter((delivery) =>
        delivery.event === event.id && replayable(delivery, subscriber)
      )
      if (targets.length === 0) return Result.fail(new Missing({}))

      const decisions = targets.map((delivery, index) => ({
        id: previewId("delivery", 2_000_000 + world.execution.decisions.length + index),
        event: event.id,
        subscriber: delivery.subscriber,
        actor: world.cast.owner.id,
        action: "retry",
        reason,
        at: world.now
      }))

      return Store.change(
        withExecution(world, {
          deliveries: replace(
            world.execution.deliveries,
            (delivery) => delivery.event === event.id && replayable(delivery, subscriber),
            (delivery) => ({
              ...delivery,
              state: "pending",
              generation: delivery.generation + 1,
              due: world.now,
              error: null
            })
          ),
          decisions: [...decisions, ...world.execution.decisions]
        })
      )
    })
)

/**
 * Fail one subscriber's delivery of an event, so it needs the owner.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const failDelivery = Store.defineAction(
  "execution.failDelivery",
  (world: World, id: string, subscriber: string) =>
    Result.flatMap(
      find(world.execution.deliveries, (delivery) => delivery.event === id && delivery.subscriber === subscriber),
      () =>
        Store.change(withExecution(world, {
          deliveries: replace(
            world.execution.deliveries,
            (delivery) => delivery.event === id && delivery.subscriber === subscriber,
            (delivery) => ({
              ...delivery,
              state: "failed",
              failures: 5,
              error: "The subscriber answered 500 Internal Server Error."
            })
          )
        }))
    )
)

/**
 * Set a subscriber's mode and capacity.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const configureSubscriber = Store.defineAction(
  "execution.configureSubscriber",
  (world: World, id: string, mode: "active" | "paused" | "draining", capacity: number | null) =>
    Result.flatMap(
      find(world.execution.subscribers, (subscriber) => subscriber.id === id),
      (subscriber) =>
        Store.change(withExecution(world, {
          subscribers: replace(world.execution.subscribers, (each) => each.id === id, () => ({
            ...subscriber,
            mode,
            capacity: capacity ?? subscriber.capacity
          }))
        }))
    )
)

type Inventory = ExecutionSlice["automations"]

const activeStates = new Set(["approval", "running", "queued", "waiting"])

// Production's checks, one for one: a save or pause names the revision it read and fails `Conflict` otherwise, a
// start needs an unpaused rule and a matching event of its source, and a decision or replay needs the run's rule
// unpaused at the run's revision.
const rehearse = (
  world: World,
  change: typeof RuleChange.Type
): Result.Result<{ readonly inventory: Inventory; readonly result: typeof ChangeResult.Type }, Conflict | Missing> => {
  const inventory = world.execution.automations
  const now = world.now

  switch (change._tag) {
    case "preview":
      return Result.succeed({
        inventory,
        result: {
          recipients: [],
          steps: change.definition.steps.map((step) => step._tag),
          maxCost: change.definition.maxCost
        }
      })
    case "save": {
      const current = inventory.definitions.find((rule) => rule.id === change.id)
      if (change.id !== undefined && current?.revision !== change.revision) return Result.fail(new Conflict({}))

      const id = change.id ?? previewId("rule", inventory.definitions.length + 1)

      return Result.succeed({
        inventory: {
          ...inventory,
          definitions: [
            {
              id,
              definition: change.definition,
              revision: (current?.revision ?? 0) + 1,
              paused: current?.paused ?? false
            },
            ...inventory.definitions.filter((rule) => rule.id !== id)
          ],
          recent: inventory.recent.map((run) =>
            run.rule === id && activeStates.has(run.state) ? { ...run, state: "superseded" } : run
          )
        },
        result: { id }
      })
    }
    case "pause": {
      const current = inventory.definitions.find((rule) => rule.id === change.id)
      if (current?.revision !== change.revision) return Result.fail(new Conflict({}))

      return Result.succeed({
        inventory: {
          ...inventory,
          definitions: inventory.definitions.map((rule) =>
            rule.id === change.id ? { ...rule, paused: change.paused } : rule
          )
        },
        result: { id: change.id }
      })
    }
    case "start": {
      const rule = inventory.definitions.find((each) => each.id === change.id && !each.paused)
      const source = world.cast.platform.apps.find((app) => app.slug === rule?.definition.source)
      const event = world.execution.events.find((each) =>
        each.id === change.event && each.app === source?.id && each.name === rule?.definition.topic &&
        each.version === rule?.definition.version
      )
      if (rule === undefined || event === undefined) return Result.fail(new Missing({}))
      if (inventory.recent.some((run) => run.rule === rule.id && run.event === event.id)) {
        return Result.fail(new Conflict({}))
      }

      const id = previewId("automationRun", inventory.recent.length)

      return Result.succeed({
        inventory: {
          ...inventory,
          recent: [{
            id,
            rule: rule.id,
            event: change.event,
            revision: rule.revision,
            created: now,
            due: now,
            trace: id.replaceAll("-", ""),
            step: 0,
            state: "queued",
            cost: 0,
            history: []
          }, ...inventory.recent]
        },
        result: { id }
      })
    }
    case "decide":
    case "replay": {
      const run = inventory.recent.find((each) => each.id === change.id)
      const rule = inventory.definitions.find((each) => each.id === run?.rule)
      if (run === undefined || rule === undefined || rule.paused || rule.revision !== run.revision) {
        return Result.fail(new Missing({}))
      }

      if (change._tag === "decide") {
        const step = rule.definition.steps[run.step]
        if (run.state !== "approval" || run.due <= now || step?._tag !== "approval" || change.step !== run.step) {
          return Result.fail(new Conflict({}))
        }
      } else if (run.state !== "failed" || run.history.length >= 64) {
        return Result.fail(new Conflict({}))
      }

      const outcome = change._tag === "replay" ? "replayed" : change.approve ? "approved" : "rejected"
      const next = change._tag === "replay"
        ? { ...run, state: "queued", due: now }
        : { ...run, state: change.approve ? "queued" : "rejected", due: now, step: run.step + 1 }

      return Result.succeed({
        inventory: {
          ...inventory,
          recent: inventory.recent.map((each) =>
            each.id === change.id
              ? { ...next, history: [...run.history, { step: run.step, at: now, outcome }] }
              : each
          )
        },
        result: { id: change.id }
      })
    }
  }
}

/**
 * The result an automation change answers, without changing the world. A preview changes nothing; the server answers
 * with this after `changeRule` applies.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const ruleResult = (world: World, change: typeof RuleChange.Type) =>
  Result.map(rehearse(world, change), ({ result }) => result)

/**
 * Save, preview, pause, start, decide or replay an automation rule. A dry run changes nothing.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const changeRule = Store.defineAction(
  "execution.changeRule",
  (world: World, change: typeof RuleChange.Type) =>
    Result.flatMap(
      rehearse(world, change),
      ({ inventory }) => Store.change(withExecution(world, { automations: inventory }))
    )
)

/**
 * Every execution action.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const executionActions: ReadonlyArray<Store.AnyAction<World>> = [
  setRunStatus,
  advanceRun,
  retryRun,
  cancelRun,
  resolveJournal,
  signalRun,
  approveRun,
  rejectRun,
  requestApproval,
  changePolicy,
  drainQueue,
  backUpQueue,
  pauseSchedule,
  removeSchedule,
  skipSchedule,
  saveSchedule,
  triggerSchedule,
  replayEvent,
  failDelivery,
  configureSubscriber,
  changeRule
]
