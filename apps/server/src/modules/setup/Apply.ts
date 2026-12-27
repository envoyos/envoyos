/**
 * Sends the staged settings to the host agent as one batch.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { audit } from "@envoyos/identity/Contract"
import type { ApplySetup } from "@envoyos/protocol/Setup"
import { Conflict, Invalid, Unavailable } from "@envoyos/sdk/Errors"
import { Effect } from "effect"

import { queue, readHostStatus } from "../system/Agent.ts"
import { openStaged, readRecord, spent } from "./Record.ts"

/**
 * Queues one batch with every staged step, or the given ones, at the host's current revision. The host tests each
 * provider again, saves those that pass and restarts the server once. Staged values stay until the host reports them
 * saved.
 *
 * @internal
 */
export const applyStaged = Effect.fnUntraced(function*(input: typeof ApplySetup.Type) {
  const { operation, steps } = input
  const status = yield* readHostStatus
  if (!status || status.offline || !status.providers) {
    return yield* new Unavailable({ detail: "The host agent does not answer. Check that its container runs." })
  }

  const { history, providers } = status
  if (history.some((item) => item.id === operation)) return { id: operation }
  if (history.some((item) => item.phase === "running")) return yield* new Conflict()

  const { staged } = yield* readRecord
  const waiting = staged.filter((item) => (!steps || steps.includes(item.step)) && !spent(item, providers))
  if (!waiting.length) {
    return yield* new Invalid({ field: "steps", detail: "Nothing waits to be saved. Set up a step first." })
  }

  const changes = yield* openStaged(waiting).pipe(
    // The vault key changed since, or a restore brought the record back without its sealed values.
    Effect.catchTag(
      ["Missing", "Reauthorize"],
      () => new Invalid({ field: "steps", detail: "The server can no longer open these values. Enter them again." })
    )
  )

  yield* audit("configuration.batch", operation)

  return yield* queue({
    action: "configuration",
    operation,
    approveRestart: true,
    edit: { action: "batch", revision: providers.revision, changes }
  })
})
