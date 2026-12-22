/**
 * Route parameters shared by preloading and rendering.
 * @stability unstable
 * @since 0.0.1
 */
import { application, traceId } from "@envoyos/protocol/Telemetry"
import { installation } from "@envoyos/react/Branding"
import { Option, Schema } from "effect"

import { type Page, pages } from "../features/shell/model/pages.ts"

/**
 * Scope window and cursor to the current route.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface View {
  readonly page: Page
  readonly since: "5m" | "15m" | "1h" | "6h" | "24h"
  readonly id: string
  readonly before: string
  readonly area?: "domains" | "delivery"
  readonly inbox?: "unread" | "count"
  readonly journalGeneration?: number
  readonly trace?: string
  readonly level?: "error" | "warning" | "info"
  readonly app?: string
  readonly mode: "all" | "slow" | "failures" | "slow,failures"
}

/**
 * Supported telemetry windows.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const windows = ["5m", "15m", "1h", "6h", "24h"] as const

/**
 * The time window a `?since=` value selects, or the installation's default.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export function windowOf(since: unknown): View["since"] {
  return windows.find((value) => value === since) ?? installation?.defaults?.timeRange ?? "1h"
}

/**
 * Pages whose rows open no record of their own, so `?id=` selects nothing.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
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
  "retention",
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
  const since = windowOf(params.get("since"))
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
    ...(page === "settings" && (area === "domains" || area === "delivery") ? { area } : {}),
    ...(page === "inbox" && folder === "unread" ? { inbox: folder } : {}),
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
