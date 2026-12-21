/**
 * The public parts of a host used for domain changes.
 * @stability unstable
 * @since 0.0.1
 */
import type { Agent } from "@envoyos/protocol/Agent"
import type { DomainRequest } from "@envoyos/protocol/Domains"

/** @internal */
export type DomainHost = Pick<typeof Agent.Type, "setup" | "domain" | "domainChange" | "history"> & {
  managed: ReadonlyArray<{ origin: string }>
  /** Server time of the report, in Unix milliseconds. Preview hosts have none. */
  checkedAt?: number | undefined
}

/** @internal */
export type DomainPreview = {
  host: DomainHost
  change: (request: DomainRequest, automatic?: boolean) => DomainHost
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
 * Name a workspace hostname by its first label. Home is the root domain or `home.`, so anything else is Home.
 *
 * ```ts
 * import { workspaceAddress } from "./features/settings/model/domain.ts"
 *
 * workspaceAddress("mcp.example.com") // { label: "MCP", host: "mcp.example.com" }
 * ```
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function workspaceAddress(host: string): WorkspaceAddress {
  const first = host.split(".")[0] ?? ""

  return { label: Object.hasOwn(services, first) ? services[first as keyof typeof services] : "Home", host }
}
