/**
 * Shared invalidation policy for the system API.
 * @stability unstable
 * @since 0.0.1
 */
function resource<const Name extends string>(name: Name) {
  const all = `system:${name}` as const
  const list = `${all}:list` as const
  const item = (id: string) => `${all}:item:${id}` as const

  return {
    list: [all, list] as const,
    detail: (id: string) => [all, item(id)] as const,
    changed: (id: string) => [list, item(id)] as const,
    invalidate: [all] as const
  }
}

const resources = {
  home: resource("home"),
  platform: resource("platform"),
  host: resource("host"),
  runs: resource("runs"),
  approvals: resource("approvals"),
  schedules: resource("schedules"),
  jobs: resource("jobs"),
  workers: resource("workers"),
  machines: resource("machines"),
  events: resource("events"),
  automations: resource("automations"),
  notifications: resource("notifications"),
  connections: resource("connections"),
  bindings: resource("bindings"),
  tools: resource("tools"),
  webhooks: resource("webhooks"),
  executions: resource("executions"),
  flows: resource("flows"),
  storage: resource("storage"),
  uploads: resource("uploads"),
  access: resource("access"),
  recovery: resource("recovery"),
  search: resource("search"),
  retention: resource("retention"),
  cache: resource("cache"),
  agents: resource("agents"),
  profiles: resource("profiles"),
  providers: resource("providers"),
  budgets: resource("budgets"),
  usage: resource("usage"),
  mcp: resource("mcp"),
  telemetry: resource("telemetry"),
  settings: resource("settings"),
  // Catch-alls for Console features that have not moved to their own resources yet.
  inventory: resource("inventory"),
  intelligence: resource("intelligence")
} as const

/**
 * Endpoint inputs identify cached responses. These keys link writes to the collections and details affected by
 * them, across filters and cursors.
 *
 * Each resource has `list` and `detail(id)` for queries, `changed(id)` for a write to one record (its lists and that
 * record, not other records) and `invalidate` for every query of the resource. `reconnect` is every resource's
 * `invalidate`, for a live stream that may have missed events. There is no shared tag, so a local refresh cannot
 * reach every query by accident.
 *
 * ```ts
 * import { queryKeys } from "@envoyos/client/QueryKeys"
 *
 * queryKeys.runs.changed("r1") // ["system:runs:list", "system:runs:item:r1"]
 * ```
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const queryKeys = {
  ...resources,
  reconnect: Object.values(resources).flatMap((keys) => keys.invalidate)
} as const
