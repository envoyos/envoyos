/**
 * Preserve only filters that the next route can use.
 * @stability unstable
 * @since 0.0.1
 */
import type { View } from "../../../lib/routeView.ts"
import type { Page } from "./pages.ts"
import { sectionOf } from "./sidebar.ts"

const detailRoutes = new Set<Page>([
  "deployments",
  "machines",
  "runs",
  "workflows",
  "schedules",
  "agent-runs",
  "storage",
  "accounts",
  "bindings",
  "devices",
  "webhooks",
  "applications"
])

/** @internal */
export function linksFor(view: View, params: URLSearchParams, scenario: string | null) {
  const { page, since, mode } = view
  return function href(target: Page, record = "", before = target === page ? view.before : "") {
    const query = new URLSearchParams({ since })
    if (scenario) query.set("preview", scenario)
    if (before) query.set("before", before)
    if (target === "inbox" && before && view.inbox === "unread") query.set("folder", "unread")

    const group = sectionOf(target)[0]
    if (group === "Observability" && page === "applications" && view.id) query.set("app", view.id)
    if (group === "Observability" && sectionOf(page)[0] === group) {
      const app = view.app ?? params.get("app")
      if (app) query.set("app", app)
    }
    if (
      target !== page && (target === "usage" || target === "budgets") && (page === "usage" || page === "budgets") &&
      view.app
    ) {
      query.set("app", view.app)
    }
    if (target === "logs" && page === "logs") {
      for (const key of ["q", "level", "trace"]) {
        const value = key === "level" ? view.level ?? params.get(key) : params.get(key)
        if (value) query.set(key, value)
      }
    }
    if (target === "traces") query.set("mode", mode)
    if (record && (detailRoutes.has(target) || target === "traces")) {
      return "/" + target + "/" + encodeURIComponent(record) + "?" + query
    }
    if (record) query.set("id", record)
    return (target === "overview" ? "/" : "/" + target) + "?" + query
  }
}
