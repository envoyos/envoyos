/**
 * A registry per authenticated operator or preview tab. Both read the same feature atoms; only the connection
 * differs.
 * @stability unstable
 * @since 0.0.1
 */
import type { SystemBootstrap } from "@envoyos/api/Bootstrap"
import { apiConnectionAtom, type LiveConnection, type PreviewConnection } from "@envoyos/client/Atoms"
import { createRuntime } from "@envoyos/react/Runtime"
import * as Requests from "@envoyos/telemetry-browser/Requests"

type Connection = Omit<LiveConnection, "onUnauthorized"> | Omit<PreviewConnection, "onUnauthorized">

/**
 * Bind one registry to `connection`. A 401 on it revokes the registry, so the session ends the same way in both
 * modes.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function bind(principal: string, grantRevision: string, connection: Connection) {
  const runtime = createRuntime({ app: "system", principal, grantRevision })

  runtime.registry.set(apiConnectionAtom, { ...connection, onUnauthorized: runtime.revoke })

  return { runtime }
}

/**
 * Bind endpoint atoms only after the owner session is verified.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function connect(origin: string, { actor, csrf, revision }: SystemBootstrap) {
  return bind(actor.id, revision, { _tag: "Live", origin, csrf, observe: Requests.observe(Requests.page) })
}
