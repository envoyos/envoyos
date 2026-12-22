/**
 * A favorite stores only a Console destination and the filters the owner pinned.
 * @stability unstable
 * @since 0.0.1
 */
import { Option, Schema } from "effect"

import type { Screen } from "../../../providers/ScreenContext.tsx"
import type { Page } from "./pages.ts"
import { pages } from "./pages.ts"
import { pageInfo, workspaceArea, workspaceLinks } from "./sidebar.ts"

const decode = Schema.decodeOption(Schema.fromJsonString(Schema.Array(Schema.Struct({
  key: Schema.String,
  name: Schema.String
}))))

const filters: Partial<Record<Page, ReadonlyArray<string>>> = {
  inbox: ["folder"],
  database: ["database"],
  usage: ["app", "provider", "role", "model", "agent"],
  budgets: ["app"],
  logs: ["app", "trace", "level", "q"],
  traces: ["app", "mode", "span"],
  metrics: ["app"],
  errors: ["app"],
  settings: ["area"]
}

/**
 * A favorite for the current view: its key with the filters worth keeping, and a name that lists them.
 * @internal
 */
export function favorite(view: Screen["view"], params: URLSearchParams, heading?: string) {
  const { page, id, since } = view
  const query = new URLSearchParams()

  if (id) query.set("id", id)
  if (id && view.before) query.set("before", view.before)

  for (const key of filters[page] ?? []) {
    const value = key === "level" ? view.level ?? params.get(key) : params.get(key)
    if (value && !(key === "mode" && value === "all")) query.set(key, value)
  }
  if (["logs", "metrics", "errors", "traces", "database", "infrastructure"].includes(page)) query.set("since", since)

  const area = workspaceArea(page, params)
  const label = view.area === "delivery"
    ? "Delivery rules"
    : workspaceLinks.find(([key]) => key === area)?.[1] ?? pageInfo(page)[1]
  const labels = ["app", "database", "level", "q", "folder", "mode", "provider", "role", "model", "agent"]
  const parts = [heading ?? label, ...labels.map((key) => query.get(key))]
  const trace = query.get("trace")

  if (trace !== null) parts.push(trace.slice(0, 8))
  if (query.has("since")) parts.push(since)
  const detail = parts.slice(1).filter(Boolean).join(", ")
  const name = detail ? parts[0] + " (" + detail + ")" : heading ?? label

  return { key: page + "?" + query, name }
}

/**
 * The saved favorites that still name a page, with their links rebuilt for the current session.
 * @internal
 */
export function savedFavorites(raw: string, href: Screen["href"]) {
  return Option.getOrElse(decode(raw), () => []).flatMap(({ key, name }) => {
    const [page, search] = key.split("?")
    const info = pages.find(([id]) => id === page)

    if (!info) return []

    const [id, , icon] = info
    const params = new URLSearchParams(search)
    const url = new URL(href(id, params.get("id") ?? "", params.get("before") ?? ""), location.origin)
    // Opening a saved view must not inherit filters from the current view.
    for (const filter of filters[id] ?? []) {
      const value = params.get(filter)
      if (value) url.searchParams.set(filter, value)
      else url.searchParams.delete(filter)
    }
    const since = params.get("since")
    if (since !== null) url.searchParams.set("since", since)

    return [{ key, name, icon, href: url.pathname + url.search }]
  })
}
