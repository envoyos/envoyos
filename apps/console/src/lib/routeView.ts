/**
 * Route parameters shared by preloading and rendering.
 * @stability unstable
 * @since 0.0.1
 */
import { Application, TraceId } from "@envoyos/protocol/Telemetry"
import { installation } from "@envoyos/react/Branding"
import { Option, Schema } from "effect"

import { type Page, pageDefinitions } from "../features/shell/model/pages.ts"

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
  const definition = pageDefinitions[page]
  const reads = (name: "area" | "level" | "trace") => definition.params?.includes(name) ?? false
  const since = windowOf(params.get("since"))
  const id = record
    ? Option.getOrElse(decodeRecord(record), () => record)
    : params.get("id") || ""
  const mode = params.get("mode")
  const apps = [...new Set(params.get("app")?.split(","))]
  const trace = params.get("trace")
  const level = params.get("level") ?? (trace || record || id ? undefined : installation?.defaults?.logLevel)
  // An intelligence page filters by one app, which may be an installation ID.
  const single = definition.apps === "intelligence"
  const area = params.get("area")
  const folder = params.get("folder")
  const view: View = {
    ...(reads("area") && (area === "domains" || area === "delivery") ? { area } : {}),
    ...(definition.views && folder === "unread" ? { inbox: folder } : {}),
    page,
    id: definition.records === false ? "" : id,
    ...(reads("level") && (level === "error" || level === "warning" || level === "info") ? { level } : {}),
    ...(reads("trace") && Schema.is(TraceId)(trace) ? { trace } : {}),
    before: params.get("before") ?? "",
    since,
    ...(definition.apps && (!single || apps.length === 1) && apps.length &&
        apps.every((value) =>
          Schema.is(Application)(value) || single && Schema.is(Schema.String.check(Schema.isUUID()))(value)
        )
      ? { app: apps.join(",") }
      : {}),
    mode: mode === "failures" || mode === "slow" || mode === "slow,failures" ? mode : "all"
  }

  return { url, params, page, name: definition.label, view }
}
