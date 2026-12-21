/**
 * Which Console queries each platform live hint changes.
 * @stability unstable
 * @since 0.0.1
 */
import { queryKeys } from "@envoyos/client/QueryKeys"
import { type LiveHint, LiveResource } from "@envoyos/sdk/Live"
import { Schema } from "effect"

/**
 * The reactivity keys a hint for one record invalidates. The record is exhaustive over `LiveResource`, so a new
 * resource kind fails the type check until it is mapped here. Kinds no Console screen shows map to no keys.
 *
 * Features that still read the legacy catch-all keys (`inventory`, `intelligence`, `connections`) keep them here
 * until their own migration item moves them to their resource.
 *
 * ```ts
 * import { liveKeys } from "./lib/liveKeys.ts"
 *
 * liveKeys.run("r1") // the runs list, run r1 and the overview
 * ```
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const liveKeys = {
  run: (id) => [...queryKeys.runs.changed(id), ...queryKeys.home.invalidate],
  approval: (id) => [...queryKeys.approvals.changed(id), ...queryKeys.runs.invalidate],
  machine: (id) => queryKeys.machines.changed(id),
  notification: () => queryKeys.notifications.invalidate,
  connection: (id) => queryKeys.connections.changed(id),
  binding: (id) => [...queryKeys.bindings.changed(id), ...queryKeys.connections.invalidate],
  integration: () => [...queryKeys.tools.invalidate, ...queryKeys.connections.invalidate],
  webhook: (id) => queryKeys.webhooks.changed(id),
  application: (id) => queryKeys.platform.changed(id),
  invitation: (id) => [...queryKeys.access.changed(id), ...queryKeys.inventory.invalidate],
  grant: (id) => [...queryKeys.access.changed(id), ...queryKeys.inventory.invalidate],
  device: (id) => [...queryKeys.access.changed(id), ...queryKeys.inventory.invalidate],
  share: (id) => [...queryKeys.access.changed(id), ...queryKeys.inventory.invalidate],
  "public-file": (id) => [...queryKeys.storage.changed(id), ...queryKeys.inventory.invalidate],
  file: (id) => [...queryKeys.storage.changed(id), ...queryKeys.inventory.invalidate],
  upload: (id) => [...queryKeys.uploads.changed(id), ...queryKeys.inventory.invalidate],
  agent: (id) => [...queryKeys.agents.changed(id), ...queryKeys.intelligence.invalidate],
  settings: () => queryKeys.settings.invalidate,
  report: () => [],
  sync: () => [],
  widget: () => [],
  item: () => [],
  demo: () => []
} satisfies Record<LiveResource, (id: string) => ReadonlyArray<string>>

const isLiveResource = Schema.is(LiveResource)

/**
 * The keys one hint or stream refresh invalidates. A `refresh` (sent after each reconnect and after any gap) and a
 * hint for a kind this build does not know invalidate every resource, because the stream may have missed changes.
 *
 * ```ts
 * import { hintKeys } from "./lib/liveKeys.ts"
 *
 * hintKeys({ refresh: true }) // queryKeys.reconnect
 * ```
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export function hintKeys(message: typeof LiveHint.Type | { readonly refresh: true }): ReadonlyArray<string> {
  if ("refresh" in message || !isLiveResource(message.resource)) return queryKeys.reconnect

  return liveKeys[message.resource](message.id)
}
