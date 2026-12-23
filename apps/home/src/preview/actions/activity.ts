/**
 * Activity transitions: new notices, reading them, and approvals arriving and being settled.
 * @stability unstable
 * @since 0.0.1
 */
import * as Store from "@envoyos/preview/Store"
import { Missing } from "@envoyos/sdk/Errors"
import { Result } from "effect"

import type { Activity } from "../world/activity.ts"
import { created, homeId } from "../world/ids.ts"
import type { World } from "../world/World.ts"

const activity = (world: World, next: Partial<Activity>, name: string, id = "feed") =>
  Store.change({ ...world, activity: { ...world.activity, ...next } }, { resource: "activity", id, name })

/**
 * A new unread notice from `app`.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const notify = Store.defineAction("activity.notify", (world: World, app: string, title: string) => {
  const id = homeId("notice", created + world.activity.inbox.length + 1)

  return activity(
    world,
    { inbox: [{ id, app, title, updated: world.now, status: "Unread" }, ...world.activity.inbox] },
    "notice.created",
    id
  )
})

/**
 * Mark every notice read.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const readAll = Store.defineAction(
  "activity.readAll",
  (world: World) =>
    activity(world, { inbox: world.activity.inbox.map((row) => ({ ...row, status: "Read" })) }, "notice.read")
)

/**
 * A new approval request from `app`.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const requestApproval = Store.defineAction("activity.requestApproval", (world: World, app: string) => {
  const id = homeId("approval", created + world.activity.approvals.length + 1)

  return activity(
    world,
    {
      approvals: [
        { id, app, title: "Allow access to files", updated: world.now, status: "Pending" },
        ...world.activity.approvals
      ]
    },
    "approval.requested",
    id
  )
})

/**
 * Settle approval `id`, which leaves the waiting list.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const settleApproval = Store.defineAction(
  "activity.settleApproval",
  (world: World, id: string) =>
    world.activity.approvals.some((row) => row.id === id)
      ? activity(
        world,
        { approvals: world.activity.approvals.filter((row) => row.id !== id) },
        "approval.settled",
        id
      )
      : Result.fail(new Missing())
)

/**
 * The owner runs `app`'s operation `name` from the palette. Its run finishes at once.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const runOperation = Store.defineAction("activity.runOperation", (world: World, app: string, name: string) => {
  const operation = world.shell.operations.find((candidate) => candidate.app === app && candidate.name === name)
  if (!operation) return Result.fail(new Missing())

  const id = homeId("run", created + world.activity.runs.length + 1)
  return activity(
    world,
    { runs: [{ id, app, title: operation.title, updated: world.now, status: "completed" }, ...world.activity.runs] },
    "run.succeeded",
    id
  )
})

/**
 * Every activity action.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const activityActions = [notify, readAll, requestApproval, settleApproval, runOperation]
