/**
 * Presentation hints use the authenticated transaction. Execution always authorizes again.
 * @stability unstable
 * @since 0.0.1
 */
import { decide } from "@envoyos/applications/Access"
import type { Installation } from "@envoyos/applications/Registry"
import { blocked } from "@envoyos/database/Capabilities"
import { CurrentTransaction } from "@envoyos/database/Database"
import { CurrentActor, RequestContext } from "@envoyos/identity/Contract"
import { deployment } from "@envoyos/integrations/Authority"
import { list } from "@envoyos/integrations/Bindings"
import { bindings, connections } from "@envoyos/integrations/Schema"
import { TelegramConfig } from "@envoyos/notifications/telegram/TelegramConfig"
import { linkStatus } from "@envoyos/notifications/TelegramCommands"
import type { Availability } from "@envoyos/sdk/Capability"
import { BindingId, type OwnerId } from "@envoyos/sdk/Identifiers"
import { and, eq } from "drizzle-orm"
import { absurd, Effect, Schema } from "effect"

import { storageAvailability } from "../storage/Installed.ts"
import { aiAvailability } from "./Services.ts"

const available: Availability = { _tag: "Available" } as const
const missing = { _tag: "NotConfigured" } as const
const refused = { _tag: "Denied" } as const
const disabled = { _tag: "Disabled" } as const
const unsupported = { _tag: "Unavailable" } as const

// Capabilities the platform implements. Other names in these namespaces do not exist.
const platform = Schema.Literals([
  "storage.objects.read",
  "storage.objects.write",
  "storage.objects.reserve",
  "storage.objects.publish",
  "storage.objects.delete",
  "storage.objects.share",
  "storage.objects.configure",
  "storage.processing.run",
  "sharing.documents",
  "intelligence.use",
  "connections.execute",
  "connections.list",
  "telegram.commands",
  "search.index",
  "search.content",
  "search.semantic",
  "search.query",
  "links.read",
  "references.resolve",
  "intents.create",
  "mcp.resources",
  "mcp.prompts",
  "mcp.skills",
  "mcp.tools",
  "notifications.send",
  "events.publish",
  "events.subscribe",
  "agents.run",
  "jobs.run",
  "telemetry.emit",
  "services.background"
])

const namespaces: ReadonlySet<string> = new Set(platform.literals.map((name) => name.split(".")[0]))

const connection = Effect.fnUntraced(function*(app: string, owner: OwnerId, resource?: string) {
  const tx = yield* CurrentTransaction
  const { traceId, now } = yield* RequestContext

  const active = yield* list({ owner, apps: [app], fresh: false, trace: traceId }, app, tx)
  if (active.some((row) => resource === undefined || row.id === resource)) return available
  if (!resource) return missing
  if (!Schema.is(BindingId)(resource)) return refused

  const [row] = yield* tx.select({ state: connections.state, policy: bindings.policy })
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
    row && (row.state === "reauthorize" || (row.policy.expiresAt !== undefined && row.policy.expiresAt <= now))
  ) {
    return { _tag: "Expired" } as const
  }
  return refused
})

/**
 * Whether an installed app can use an operation now, as a presentation hint. Execution authorizes again.
 * @internal
 */
export const availability = Effect.fn("Installed.discovery")(function*(
  client: Installation,
  operation: string,
  resource?: string
) {
  const tx = yield* CurrentTransaction
  const actor = yield* CurrentActor

  const access = yield* decide(client, { operation, resource: resource ?? "*" }, true)
  if (access.decision !== "allow") return refused

  // An app-defined operation is a permission the app enforces itself, so the grant decision is its availability.
  // A name in a platform namespace that this platform does not implement cannot work, whatever the grant says.
  if (!Schema.is(platform)(operation)) return namespaces.has(operation.split(".")[0]) ? unsupported : available

  const manifest = client.release.manifest
  const owner = actor?.kind === "owner" ? actor.id : undefined

  switch (operation) {
    case "storage.objects.read":
    case "storage.objects.write":
    case "storage.objects.reserve":
    case "storage.objects.publish":
    case "storage.objects.delete":
    case "storage.objects.share":
    case "storage.objects.configure":
    case "storage.processing.run":
      return owner ? yield* storageAvailability(client, resource, operation) : refused
    case "sharing.documents":
      return owner && manifest.resources?.some((item) => !resource || item.name === resource) ? available : refused
    case "intelligence.use":
      return owner ? yield* aiAvailability(client, resource) : refused
    case "connections.execute":
      return owner ? yield* connection(client.id, owner, resource) : refused
    case "telegram.commands":
      if (!owner) return refused
      if (!(yield* TelegramConfig).token) return disabled
      return (yield* linkStatus(tx, owner)) ? available : missing
    case "search.index":
    case "search.content":
    case "search.semantic":
      if (!owner || (resource && !manifest.resources?.some((item) => item.name === resource))) return refused
      return (yield* blocked(tx, "search", [client.id])) ? disabled : available
    case "mcp.resources":
    case "mcp.prompts":
    case "mcp.skills":
    case "mcp.tools":
      if (!owner) return refused
      return (yield* blocked(tx, "mcp", [client.id])) ? disabled : available
    case "notifications.send":
      if (!owner || (resource && !manifest.notifications?.includes(resource))) return refused
      return manifest.notifications?.length ? available : missing
    case "search.query":
    case "links.read":
    case "references.resolve":
    case "intents.create":
    case "events.publish":
    case "events.subscribe":
    case "agents.run":
    case "jobs.run":
    case "connections.list":
    case "telemetry.emit":
    case "services.background":
      return owner ? available : refused
    default:
      return absurd(operation)
  }
})
