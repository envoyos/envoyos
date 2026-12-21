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
