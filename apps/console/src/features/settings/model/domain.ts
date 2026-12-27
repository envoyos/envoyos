/**
 * The public parts of a host used for domain changes.
 * @stability unstable
 * @since 0.0.1
 */
import type { Agent } from "@envoyos/protocol/Agent"

/**
 * The host report fields the domain screens read.
 * @internal
 */
export type DomainHost = Pick<typeof Agent.Type, "setup" | "domain" | "domainChange" | "history"> & {
  managed: ReadonlyArray<{ origin: string }>
  /** Server time of the report, in Unix milliseconds. */
  checkedAt?: number | undefined
}

/**
 * One copyable workspace address: the service's name and its hostname.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type WorkspaceAddress = {
  readonly label: "Home" | "API" | "Console" | "Sharing" | "MCP"
  readonly host: string
}

const services = { api: "API", console: "Console", share: "Sharing", mcp: "MCP" } as const

/**
 * The hosts of the workspace itself, named by what they serve. The host reports app hosts in the same list, so those
 * are left out.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export function workspaceAddresses(host: DomainHost): ReadonlyArray<WorkspaceAddress> {
  const apps = new Set(host.managed.map((app) => new URL(app.origin).hostname))

  return (host.setup?.hosts ?? []).filter((name) => !apps.has(name)).map((name) => {
    const first = name.split(".")[0] ?? ""

    return { label: Object.hasOwn(services, first) ? services[first as keyof typeof services] : "Home", host: name }
  })
}
