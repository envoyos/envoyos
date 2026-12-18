/**
 * Presentation hints use the authenticated transaction. Execution always authorizes again.
 * @stability unstable
 * @since 0.0.1
 */
import { decide, type Installation } from "@envoyos/applications/Registry"
import { blocked } from "@envoyos/database/Capabilities"
import type { Call } from "@envoyos/identity/Contract"
import { deployment } from "@envoyos/integrations/Authority"
import { list } from "@envoyos/integrations/Bindings"
import { bindings, connections } from "@envoyos/integrations/Schema"
import { linkStatus } from "@envoyos/notifications/TelegramCommands"
import type { Availability } from "@envoyos/sdk/Capability"
import { and, eq } from "drizzle-orm"
import { Config, Effect, Option, Schema } from "effect"
import { storageAvailability } from "../storage/Installed.ts"
import { aiAvailability } from "./Services.ts"

const available: Availability = { _tag: "Available" } as const
const missing = { _tag: "NotConfigured" } as const
const denied = { _tag: "Denied" } as const
const disabled = { _tag: "Disabled" } as const

const connection = Effect.fnUntraced(function*(call: Call, app: string, owner: string, resource?: string) {
  const active = yield* list({ owner, apps: [app], fresh: false, trace: call.traceId }, app, call.tx)
  if (active.some((row) => resource === undefined || row.id === resource)) return available
  if (!resource) return missing
  if (!Schema.is(Schema.String.check(Schema.isUUID()))(resource)) return denied

  const [row] = yield* call.tx.select({ state: connections.state, policy: bindings.policy })
    .from(bindings).innerJoin(connections, eq(bindings.connection, connections.id))
    .where(
      and(
        eq(bindings.id, resource),
        eq(bindings.app, app),
        eq(bindings.owner, owner),
        eq(bindings.environment, yield* deployment)
      )
    )

  if (
    row && (row.state === "reauthorize" || (row.policy.expiresAt !== undefined && row.policy.expiresAt <= call.now))
  ) {
    return { _tag: "Expired" } as const
  }
  return denied
})

/** @internal */
export const availability = Effect.fn("Installed.discovery")(function*(
  call: Call,
  client: Installation,
  operation: string,
  resource?: string
) {
  const access = yield* decide(call, client, { operation, resource: resource ?? "*" }, true)
  if (access.decision !== "allow") return denied

  const manifest = client.release.manifest
  const owner = call.actor?.kind === "owner" ? call.actor.id : undefined
  if (operation.startsWith("storage.")) {
    return owner ? yield* storageAvailability(call, client, resource, operation) : denied
  }
  switch (operation) {
    case "sharing.documents":
      return owner && manifest.resources?.some((item) => !resource || item.name === resource) ? available : denied
    case "intelligence.use":
      return owner ? yield* aiAvailability(call, client, resource) : denied
    case "connections.execute":
      return owner ? yield* connection(call, client.id, owner, resource) : denied
    case "telegram.commands":
      if (!owner) return denied
      if (Option.isNone(yield* Config.option(Config.Redacted("TELEGRAM_BOT_TOKEN")))) return disabled
      return (yield* linkStatus(call.tx, owner)) ? available : missing
    case "search.index":
    case "search.content":
    case "search.semantic":
      if (!owner || (resource && !manifest.resources?.some((item) => item.name === resource))) return denied
      return (yield* blocked(call.tx, "search", [client.id])) ? disabled : available
    case "mcp.resources":
    case "mcp.prompts":
    case "mcp.skills":
    case "mcp.tools":
      if (!owner) return denied
      return (yield* blocked(call.tx, "mcp", [client.id])) ? disabled : available
    case "notifications.send":
      if (!owner || (resource && !manifest.notifications?.includes(resource))) return denied
      return manifest.notifications?.length ? available : missing
    case "events.publish":
    case "agents.run":
    case "jobs.run":
    case "connections.list":
    case "telemetry.emit":
    case "services.background":
      return owner ? available : denied
    default:
      return available
  }
})
