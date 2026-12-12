/**
 * Local operator rehearsal. No HTTP clients or event streams are mounted here.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"

import { bind } from "../lib/atomRegistry.ts"
import { previewActions } from "./actions.ts"
import { createWorld } from "./world/console.ts"

/**
 * Independent sample records for one preview tab.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export function preview(scenario: string) {
  const world = createWorld(scenario)
  const { records, fixtures, now, minute, trace, runs } = world

  return bind("preview", "local", {
    list: (view) =>
      scenario === "loading"
        ? Effect.never
        : scenario === "error" || scenario === "offline"
        ? Effect.fail(scenario)
        : Effect.sync(() => scenario === "empty" ? [] : [...records(view)]),
    detail: ({ page, id }) => Effect.sync(() => {
      if (page === "incidents" || page === "alerts") {
        return [{ at: now - 5 * minute, body: "Waiting for account authorization." }]
      }
      if (page === "accounts") return fixtures.bindings.filter((item) => item.connection === id)
      if (page === "webhooks") return [{ id: "delivery-1", state: "failed", name: "Issue updated" }]
      if (page === "events" || page === "activity") return [{ subscriber: "Search index", state: "Delivered" }]
      if (page === "runs" || page === "queues") {
        return [
          { name: "Started", at: now - 4 * minute, trace },
          { name: "Read account", at: now - 3 * minute },
          { name: runs.find((run) => run.id === id)?.status, at: now - 2 * minute }
        ]
      }
      return []
    }),
    write: previewActions(world)
  })
}
