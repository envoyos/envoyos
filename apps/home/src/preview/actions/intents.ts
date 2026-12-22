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

  const runs: ReadonlyArray<Row> = declared.operation
    ? [{
      id: "run-p" + (world.activity.runs.length + 1),
      app,
      title: declared.title,
      updated: world.now,
      status: "Succeeded"
    }]
    : []

  return Store.change(
    {
      ...world,
      intents: {
        items: world.intents.items.map((candidate) =>
          candidate.id === id ? { ...candidate, sent: { app, handler } } : candidate
        )
      },
      activity: { ...world.activity, runs: [...runs, ...world.activity.runs] }
    },
    { resource: "intent", id, name: "intent.sent" }
  )
})

/**
 * Every intent action.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const intentActions = [sendIntent]
