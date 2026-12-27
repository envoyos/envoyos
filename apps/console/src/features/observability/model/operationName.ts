/**
 * The readable name of an operation in a log or trace.
 * @stability unstable
 * @since 0.0.1
 */
import { humanize } from "../../../lib/humanize.ts"

const known: Readonly<Record<string, string>> = {
  "/installed/worker": "App worker request",
  "/installed/session": "App session"
}

/**
 * An operation in words. A request keeps its method and path, since that is what identifies it.
 *
 * ```ts
 * import { operationName } from "./features/observability/model/operationName.ts"
 *
 * operationName("/system/telemetry/logs") // "Logs request"
 * ```
 * @stability unstable
 * @category presentation
 * @since 0.0.1
 */
export function operationName(route: string) {
  const topic = /^\/system\/telemetry\/([a-z]+)$/.exec(route)?.[1]
  if (topic) return humanize(topic) + " request"

  return known[route] ?? (route.includes(" ") ? route : humanize(route))
}
