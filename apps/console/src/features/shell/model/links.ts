/**
 * Preserve only filters that the next route can use.
 * @stability unstable
 * @since 0.0.1
 */
import type { View } from "../../../lib/routeView.ts"
import { type Page, pageDefinitions } from "./pages.ts"

/**
 * The `href` builder of a view. Each link keeps the time range, preview and the filters the target page reads.
 * @internal
 */
export function linksFor(view: View, params: URLSearchParams, scenario: string | null) {
  const { page, since, mode } = view
  const from = pageDefinitions[page]

  return function href(target: Page, record = "", before = target === page ? view.before : "") {
    const to = pageDefinitions[target]
    const query = new URLSearchParams({ since })

    if (scenario) query.set("preview", scenario)
    if (before) query.set("before", before)
    if (to.views && before && view.inbox === "unread") query.set("folder", "unread")

    if (to.apps === "telemetry" && from.appRecord && view.id) query.set("app", view.id)
    if (to.apps === "telemetry" && from.apps === "telemetry") {
      const app = view.app ?? params.get("app")
      if (app) query.set("app", app)
    }
    if (to.apps === "intelligence" && from.apps === "intelligence" && target !== page && view.app) {
      query.set("app", view.app)
    }
    if (target === page) {
      for (const key of from.keep ?? []) {
        const value = key === "level" ? view.level ?? params.get(key) : params.get(key)
        if (value) query.set(key, value)
      }
    }
    if (to.signals === "traces") query.set("mode", mode)
    // A record key may span segments, as a workflow's `<app>/<job>` does.
    if (record && to.recordPath) {
      return "/" + target + "/" + record.split("/").map(encodeURIComponent).join("/") + "?" + query
    }
    if (record) query.set("id", record)

    return (to.path ?? "/" + target) + "?" + query
  }
}
