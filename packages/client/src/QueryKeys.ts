/**
 * Shared invalidation policy for the system API.
 * @stability unstable
 * @since 0.0.1
 */
const live = "system:live"

function resource<const Name extends string>(name: Name) {
  const all = `system:${name}` as const
  const list = `${all}:list` as const
  const item = (id: string) => `${all}:item:${id}` as const

  return {
    list: [live, all, list] as const,
    detail: (id: string) => [live, all, item(id)] as const,
    changed: (id: string) => [list, item(id)] as const,
    invalidate: [all] as const
  }
}

/**
 * Endpoint inputs identify cached responses. These keys link writes to the
 * collections and details affected by them, across filters and cursors.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const queryKeys = {
  reconnect: [live],
  home: resource("home"),
  platform: resource("platform"),
  runs: resource("runs"),
  schedules: resource("schedules"),
  machines: resource("machines"),
  events: resource("events"),
  notifications: resource("notifications"),
  connections: resource("connections"),
  webhooks: resource("webhooks"),
  inventory: resource("inventory"),
  intelligence: resource("intelligence"),
  telemetry: resource("telemetry")
} as const
