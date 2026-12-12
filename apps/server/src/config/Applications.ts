/**
 * Application registry validation and host isolation.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Application } from "@envoyos/protocol/Application"
import * as Schema from "effect/Schema"

const reserved = [
  "auth",
  "share",
  "login",
  "callback",
  "authorize",
  "api",
  "console",
  "ui",
  "mcp",
  "health",
  "system",
  "docs",
  "core",
  "storage",
  "events",
  "search",
  "identity",
  "settings",
  "worker",
  "workflows",
  "integrations",
  "notifications",
  "webhooks",
  "intelligence",
  "public",
  "information-schema"
]
const label = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/

/**
 * Validates host names and reserved prefixes before enabling applications.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export function applications(domain: string, entries: unknown, disabled: ReadonlyArray<string> = []) {
  if (domain.length > 253 || !domain.split(".").every((part) => label.test(part))) {
    throw new Error("Invalid ENVOYOS_DOMAIN")
  }

  const ids = new Set<string>(reserved)
  const hosts = new Set([domain, ...reserved.map((id) => id + "." + domain)])
  const commands = new Set<string>()

  const apps = Schema.decodeUnknownSync(Schema.Array(Application))(entries)

  for (const { id, host, commands: keys } of apps) {
    if (ids.has(id)) throw new Error("Duplicate or reserved API prefix: " + id)
    if (hosts.has(host)) throw new Error("Duplicate or reserved host: " + host)
    if (host.length > 253 || !host.endsWith("." + domain) || !label.test(host.slice(0, -domain.length - 1))) {
      throw new Error("Invalid application host for " + id)
    }

    for (const key of keys) {
      if (commands.has(key)) throw new Error("Duplicate command: " + key)
      commands.add(key)
    }

    ids.add(id)
    hosts.add(host)
  }

  for (const id of disabled) {
    if (!apps.some((app) => app.id === id)) throw new Error("Unknown disabled application: " + id)
  }

  return apps.filter((app) => !disabled.includes(app.id))
}
