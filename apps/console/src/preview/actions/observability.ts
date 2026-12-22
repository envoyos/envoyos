/**
 * The observability domain's actions: pure transitions over logs, traces, error reports and the telemetry pipeline,
 * named `observability.<verb>`. No live resource names telemetry, so each change sends no event and the store sends
 * a refresh, which reloads every telemetry read the way a reconnect does.
 * @stability unstable
 * @since 0.0.1
 */
import * as Store from "@envoyos/preview/Store"
import type { Level } from "@envoyos/protocol/Telemetry"
import { Missing } from "@envoyos/sdk/Errors"
import { Result } from "effect"

import { previewTraceId } from "../ids.ts"
import { type Delivery, type Freshness, logLine, type ObservabilitySlice, traceSpans } from "../world/observability.ts"
import type { World } from "../world/World.ts"

const update = (world: World, patch: Partial<ObservabilitySlice>) =>
  Store.change({ ...world, observability: { ...world.observability, ...patch } })

// Rows added by actions sit after the generated ones, so their ids never repeat a generated row's. It is a multiple
// of the six log messages and the five trace templates, so an offset from it picks a message or template.
const added = 120_000

/**
 * Write a new log line for `app` at `level`, as a server emits one. The logs page shows it on its next read.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const writeLog = Store.defineAction(
  "observability.writeLog",
  (world: World, app: string, severity: typeof Level.Type) => {
    const { logs, spans } = world.observability
    const traces = new Set(spans.map((span) => span.trace)).size
    // Pick the generated message whose level matches, so the line reads like one the server writes.
    const index = added + logs.length * 6 + (severity === "error" ? 5 : severity === "warning" ? 3 : 0)

    return update(world, { logs: [logLine(index, world.now, app, traces), ...logs] })
  }
)

/**
 * Record a new trace for `app` now. `failed` picks the account sync, whose provider call fails; otherwise a fast
 * page load.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const recordTrace = Store.defineAction(
  "observability.recordTrace",
  (world: World, app: string, failed: boolean) => {
    const { spans } = world.observability
    const count = new Set(spans.map((span) => span.trace)).size
    // Templates repeat every five traces: 0 is the failing sync and 1 the page load.
    const index = added + count * 5 + (failed ? 0 : 1)

    return update(world, { spans: [...traceSpans(index, world.now - 1500, app), ...spans] })
  }
)

/**
 * Report an internal error for `app`, as the error destination receives one.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const reportError = Store.defineAction(
  "observability.reportError",
  (world: World, app: string, operation: string, reason: string) => {
    const { faults } = world.observability

    return update(world, {
      faults: [{
        ...logLine(added + faults.length * 6 + 5, world.now, app, 0),
        operation,
        reason,
        trace: previewTraceId(added + faults.length),
        outcome: "error"
      }, ...faults]
    })
  }
)

/**
 * Acknowledge every reported error, which clears them from the errors page. With none reported it refuses
 * `Missing`.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const acknowledgeErrors = Store.defineAction(
  "observability.acknowledgeErrors",
  (world: World) => world.observability.faults.length ? update(world, { faults: [] }) : Result.fail(new Missing({}))
)

/**
 * Set how fresh the telemetry sources are: reporting, stopped 45 minutes ago, or never reported.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const setFreshness = Store.defineAction(
  "observability.setFreshness",
  (world: World, freshness: Freshness) => update(world, { freshness })
)

/**
 * Set how telemetry reaches its destination: healthy, dropping some logs, or losing most exports.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const setDelivery = Store.defineAction(
  "observability.setDelivery",
  (world: World, delivery: Delivery) => update(world, { delivery })
)

/**
 * Keep telemetry on the server, or export it to Axiom.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const setProvider = Store.defineAction(
  "observability.setProvider",
  (world: World, provider: ObservabilitySlice["provider"]) => update(world, { provider })
)

/**
 * Every observability action.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const observabilityActions: ReadonlyArray<Store.AnyAction<World>> = [
  writeLog,
  recordTrace,
  reportError,
  acknowledgeErrors,
  setFreshness,
  setDelivery,
  setProvider
]
