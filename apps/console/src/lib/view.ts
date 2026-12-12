/**
 * Route parameters shared by preloading and rendering.
 * @stability unstable
 * @since 0.0.1
 */
import type { View } from "../features/records/model/records.ts"
import { pages } from "../features/shell/model/pages.ts"
import type { ConsoleContext } from "../routes/__root.tsx"

/**
 * Supported telemetry windows.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const windows = ["5m", "15m", "1h", "6h", "24h"] as const

/**
 * Decode route selection and time range.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export function parseRoute(current: string) {
  const url = new URL(current, location.origin)
  const params = url.searchParams
  const detail = /^\/(applications|traces)\/([^/]+)\/?$/.exec(url.pathname)
  const [page, name, Icon] = pages.find(([key]) => detail ? key === detail[1] : url.pathname === "/" + key) ??
    pages[0]!
  const since = windows.find((value) => value === params.get("since")) ?? "1h"
  const id = detail?.[2] ?? params.get("id") ?? ""
  const mode = params.get("mode") === "failures" ? "failures" : "slow"
  const level = params.get("level")
  const view: View = {
    page,
    id,
    ...(page === "logs" && (level === "error" || level === "warning" || level === "info") ? { level } : {}),
    before: params.get("before") ?? "",
    since,
    mode
  }
  return { url, params, page, name, Icon, view }
}

/**
 * Only the trace waterfall changes the collection on selection.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export function listView(view: View): View {
  return { ...view, id: view.page === "traces" ? view.id : "" }
}

/**
 * Start the screen atom in the grant registry without blocking navigation.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export function preloadView({ context, location }: { context: ConsoleContext; location: { href: string } }) {
  const { view } = parseRoute(location.href)
  const { operator } = context

  operator.runtime.registry.get(operator.list(listView(view)).atom)
}
