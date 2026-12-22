/**
 * A registry per authenticated operator or preview tab. Both read the same feature atoms; only the connection
 * differs.
 * @stability unstable
 * @since 0.0.1
 */
import type { SystemBootstrap } from "@envoyos/api/Bootstrap"
import { ConsoleShell } from "@envoyos/api/Dashboard"
import { apiConnectionAtom, type LiveConnection, type PreviewConnection } from "@envoyos/client/Connection"
import { createRuntime } from "@envoyos/react/Runtime"
import * as Requests from "@envoyos/telemetry-browser/Requests"
import { Schema } from "effect"

import { launchReads } from "../features/shell/atoms/launchReads.ts"

type Connection = Omit<LiveConnection, "onUnauthorized"> | Omit<PreviewConnection, "onUnauthorized">

/**
 * Bind one registry to `connection`. A 401 on it revokes the registry, so the session ends the same way in both
 * modes. `shell` seeds the shell's first reads.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function bind(principal: string, grantRevision: string, connection: Connection, shell?: ConsoleShell) {
  const runtime = createRuntime({ app: "system", principal, grantRevision }, shell && launchReads(shell))

  runtime.registry.set(apiConnectionAtom, { ...connection, onUnauthorized: runtime.revoke })

  return { runtime }
}

/**
 * Bind endpoint atoms only after the owner session is verified.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function connect(origin: string, { actor, csrf, revision, shell }: SystemBootstrap) {
  // The entry decodes `shell` as unknown to keep these schemas out of the first download. The server encoded it with
  // the same release's schema, so a mismatch is a defect.
  return bind(
    actor.id,
    revision,
    { _tag: "Live", origin, csrf, observe: Requests.observe(Requests.page) },
    shell === undefined ? undefined : Schema.decodeUnknownSync(ConsoleShell)(shell)
  )
}
