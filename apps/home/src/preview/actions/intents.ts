/**
 * Intent transitions: the owner sends an item to the app they picked. A share or capture also writes the run the
 * handler's operation would start, so the activity feed shows where the item went.
 * @stability unstable
 * @since 0.0.1
 */
import * as Store from "@envoyos/preview/Store"
import { Conflict, Missing } from "@envoyos/sdk/Errors"
import { Result } from "effect"

import type { Row } from "../world/activity.ts"
import { created, homeId } from "../world/ids.ts"
import type { World } from "../world/World.ts"

/**
 * Send intent `id` to `handler` of app `app`. An intent goes once, before it expires.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const sendIntent = Store.defineAction("intents.send", (
  world: World,
  id: string,
  app: string,
  handler: string
): Result.Result<Store.Change<World>, Missing | Conflict> => {
  const intent = world.intents.items.find((candidate) => candidate.id === id)
  const target = world.desktop.apps.find((candidate) => candidate.id === app)
  const declared = target?.handles?.find((candidate) => candidate.id === handler)
  if (!intent || !declared) return Result.fail(new Missing())
  if (intent.sent || intent.expiresAt <= world.now) return Result.fail(new Conflict())

  // Core starts a run for every sent intent. Only a handler with an operation shows it in the feed.
  const run = homeId("run", created + world.activity.runs.length + 1)
  const runs: ReadonlyArray<Row> = declared.operation
    ? [{
      id: run,
      app,
      title: declared.title,
      updated: world.now,
      status: "completed"
    }]
    : []

  return Store.change(
    {
      ...world,
      intents: {
        items: world.intents.items.map((candidate) =>
          candidate.id === id ? { ...candidate, sent: { app, handler, run } } : candidate
        )
      },
      activity: { ...world.activity, runs: [...runs, ...world.activity.runs] }
    },
    { resource: "intent", id, name: "intent.sent" }
  )
})

/**
 * Capture `text` from Home with `handler` of app `app`, under the intent id `id`. It is sent at once, so it lands in
 * the activity feed as the handler's run.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const captureText = Store.defineAction("intents.capture", (
  world: World,
  id: string,
  app: string,
  handler: string,
  text: string
): Result.Result<Store.Change<World>, Missing | Conflict> => {
  const target = world.desktop.apps.find((candidate) => candidate.id === app)
  const declared = target?.handles?.find((candidate) => candidate.id === handler && candidate.action === "capture")
  if (!declared) return Result.fail(new Missing())
  if (world.intents.items.some((candidate) => candidate.id === id)) return Result.fail(new Conflict())

  const run = homeId("run", created + world.activity.runs.length + 1)

  return Store.change(
    {
      ...world,
      intents: {
        items: [...world.intents.items, {
          id,
          source: "home",
          action: "capture",
          subject: { text },
          expiresAt: world.now + 10 * 60_000,
          sent: { app, handler, run }
        }]
      },
      activity: {
        ...world.activity,
        runs: [{
          id: run,
          app,
          title: declared.title,
          updated: world.now,
          status: "completed"
        }, ...world.activity.runs]
      }
    },
    { resource: "intent", id, name: "intent.captured" }
  )
})

/**
 * Every intent action.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const intentActions = [sendIntent, captureText]
