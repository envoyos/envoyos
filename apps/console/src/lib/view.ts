/**
 * Route parameters shared by preloading and rendering.
 * @stability unstable
 * @since 0.0.1
 */
import { application, traceId } from "@envoyos/protocol/Telemetry"
import { installation } from "@envoyos/react/Branding"
import { Option, Schema } from "effect"

import { type Page, pages } from "../features/shell/model/pages.ts"
import type { ConsoleContext } from "../routes/__root.tsx"
import type { View } from "./records.ts"

/**
 * Supported telemetry windows.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const windows = ["5m", "15m", "1h", "6h", "24h"] as const

/** @internal */
export const unreadView = { page: "inbox", inbox: "count", since: "1h", id: "", before: "", mode: "all" } as const

export const collectionOnly = new Set<Page>([
  "automations",
  "inbox",
  "activity",
  "infrastructure",
  "database",
  "metrics",
  "errors",
  "cache",
  "search",
  "guests",
  "sessions",
  "credentials",
  "notifications",
  "settings",
  "services",
  "updates",
  "providers",
  "ai-access",
  "models",
  "agents",
  "mcp",
  "usage",
  "budgets"
])

const decodeRecord = Option.liftThrowable(decodeURIComponent)

/**
 * Decode route selection and time range.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export function parseRoute(current: string, page: Page) {
  const url = new URL(current, location.origin)
  const params = url.searchParams
  const record = url.pathname.split("/")[2]
  const [, name, Icon] = pages.find(([key]) => key === page)!
  const since = windows.find((value) => value === params.get("since")) ?? installation?.defaults?.timeRange ?? "1h"
  const id = record
    ? Option.getOrElse(decodeRecord(record), () => record)
    : params.get("id") || ""
  const mode = params.get("mode")
  const apps = [...new Set(params.get("app")?.split(","))]
  const trace = params.get("trace")
  const level = params.get("level") ?? (trace || record || id ? undefined : installation?.defaults?.logLevel)
  const appFilter = page === "traces" || page === "logs" || page === "metrics" || page === "errors" ||
    ((page === "usage" || page === "budgets") && apps.length === 1)
  const area = params.get("area")
  const folder = params.get("folder")
  const view: View = {
    ...(page === "settings" && (area === "appearance" || area === "domains" || area === "delivery") ? { area } : {}),
    ...(page === "inbox" && (folder === "unread" || folder === "alerts") ? { inbox: folder } : {}),
    page,
    id: collectionOnly.has(page) ? "" : id,
    ...(page === "logs" && (level === "error" || level === "warning" || level === "info") ? { level } : {}),
    ...(page === "logs" && Schema.is(traceId)(trace) ? { trace } : {}),
    before: params.get("before") ?? "",
    since,
    ...(appFilter && apps.length &&
        apps.every((value) =>
          Schema.is(application)(value) ||
          (page === "usage" || page === "budgets") && Schema.is(Schema.String.check(Schema.isUUID()))(value)
        )
      ? { app: apps.join(",") }
      : {}),
    mode: mode === "failures" || mode === "slow" || mode === "slow,failures" ? mode : "all"
  }
  return { url, params, page, name, Icon, view }
}

/**
 * Load runs directly even when they have left the recent list.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export function listView(view: View): View {
  // Usage filters the same daily totals and requests locally across applications.
  if (view.page === "usage") {
    const { app: _app, ...usage } = view
    return usage
  }
  if (view.page === "inbox" && view.inbox === "alerts") return { ...view, page: "alerts" as const }
  return { ...view, id: view.page === "traces" || view.page === "runs" ? view.id : "" }
}

/**
 * Start the screen atom in the grant registry without blocking navigation.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export function preloadView(page: Page) {
  return ({ context, location }: { context: ConsoleContext; location: { href: string } }) => {
    const { view } = parseRoute(location.href, page)
    const { operator } = context

    operator.runtime.registry.get(operator.list(listView(view)).atom)
  }
}
