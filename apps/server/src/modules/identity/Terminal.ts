/**
 * Read-only operator snapshots for explicitly paired system terminals.
 * @stability unstable
 * @since 0.0.1
 */
import { definitions, runs as agentRuns } from "@envoyos/agents/Schema"
import * as Budgets from "@envoyos/ai/Budgets"
import * as Connections from "@envoyos/ai/Connections"
import * as Models from "@envoyos/ai/Models"
import * as Reports from "@envoyos/ai/Reports"
import { listActive } from "@envoyos/applications/Registry"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { CurrentTransaction, Database } from "@envoyos/database/Database"
import { devices, invitations } from "@envoyos/identity/access/Schema"
import { audit, RequestContext } from "@envoyos/identity/Contract"
import { deployment } from "@envoyos/integrations/Authority"
import { bindings, connections } from "@envoyos/integrations/Schema"
import { clients } from "@envoyos/mcp/Schema"
import * as Diagnostics from "@envoyos/operations/Diagnostics"
import { interval } from "@envoyos/operations/Query"
import * as Summaries from "@envoyos/operations/Summaries"
import type { Application } from "@envoyos/protocol/Application"
import type { TerminalOptions, TerminalSubcommand } from "@envoyos/protocol/IdentityDevices"
import { externalReports } from "@envoyos/recovery/External"
import { Forbidden, Invalid, Unauthorized } from "@envoyos/sdk/Errors"
import type { OwnerId } from "@envoyos/sdk/Identifiers"
import { shares } from "@envoyos/sharing/Schema"
import { usage } from "@envoyos/storage/uploads/Quota"
import { TelemetryConfig } from "@envoyos/telemetry/TelemetryConfig"
import { machines } from "@envoyos/workflows/machines/Schema"
import { schedules } from "@envoyos/workflows/scheduling/Schema"
import { runs } from "@envoyos/workflows/Schema"
import { and, count, desc, eq, gt, inArray, isNull, lt, max, or } from "drizzle-orm"
import { Effect } from "effect"

import { installedApplications } from "../system/http.ts"

// These read outside the database, so they run after the device check commits.
type Deferred = "logs" | "traces" | "trace" | "metrics" | "backup"

// The apps a terminal may name, and the key Core stores each one's records under. The owner names a configured app
// by its ID and an installed app by its slug. Core keys an installed app's records by its installation ID.
interface Scope {
  readonly known: ReadonlyMap<string, string>
  readonly app: string | undefined
  readonly catalog: ReadonlyArray<Application>
}

// Refresh the last use at most once a minute, like every other paired client. The update commits on its own after
// the snapshot, so a read never holds the device row.
const touch = Effect.fnUntraced(function*(id: typeof devices.$inferSelect.id, now: number) {
  const db = yield* Database

  yield* db.update(devices).set({ lastUse: now }).where(
    and(eq(devices.id, id), or(isNull(devices.lastUse), lt(devices.lastUse, now - 60_000)))
  )
})

/**
 * Project only safe columns. The only write a paired terminal can request is self-revocation, and only that command
 * locks the device row. An unknown, revoked or expired terminal token fails `Unauthorized`, so the client pairs
 * again. A filter the request cannot use fails `Invalid`. Returns the snapshot as an effect to run after the device
 * check commits, so telemetry provider and backup report reads hold no transaction.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const terminal = Effect.fnUntraced(
  function*(
    token: string,
    command: typeof TerminalSubcommand.Type,
    apps: ReadonlyArray<Application>,
    options: typeof TerminalOptions.Type = {}
  ) {
    const tx = yield* CurrentTransaction
    const request = yield* RequestContext

    const found = tx.select().from(devices).where(and(
      eq(devices.tokenDigest, sha256Base64Url(token)),
      eq(devices.kind, "terminal"),
      eq(devices.app, "system"),
      eq(devices.revoked, false),
      gt(devices.expires, request.now)
    ))
    const [device] = command === "logout" ? yield* found.for("update") : yield* found

    if (!device?.owner) return yield* new Unauthorized()
    if (!device.actions.includes("inspect")) return yield* new Forbidden()

    const known = new Map<string, string>([
      ...request.apps.map((app) => [app, app] as const),
      ...(yield* listActive()).map((row) => [row.slug, row.id] as const)
    ])
    const app = options.app === undefined ? undefined : known.get(options.app)
    if (options.app !== undefined && app === undefined) return yield* new Invalid()

    const result = isDeferred(command)
      ? yield* deferred(command, options, known, app)
      : Effect.succeed(
        yield* snapshot({ ...device, owner: device.owner }, command, { known, app, catalog: apps }, options)
      )

    return Effect.gen(function*() {
      const value = yield* result
      if (command !== "logout") yield* touch(device.id, request.now)

      return value
    })
  }
)

const isDeferred = (command: typeof TerminalSubcommand.Type): command is Deferred =>
  ["logs", "traces", "trace", "metrics", "backup"].includes(command)

const deferred = Effect.fnUntraced(function*(
  command: Deferred,
  options: typeof TerminalOptions.Type,
  known: ReadonlyMap<string, string>,
  app: string | undefined
) {
  switch (command) {
    case "logs":
      return Effect.map(
        Diagnostics.read({ kind: "logs", app, level: options.level }, options.since),
        ({ rows }) => ({ command, data: rows })
      )
    case "traces":
      return Effect.map(
        Diagnostics.read({ kind: "search", app, mode: options.mode ?? "all" }, options.since),
        (data) => ({ command, data })
      )
    case "trace":
      if (!options.id) return yield* new Invalid()
      return Effect.map(
        Diagnostics.read({ kind: "trace", id: options.id }, options.since),
        (data) => ({ command, data })
      )
    case "metrics":
      return Effect.map(
        Summaries.read(app ? [app] : [...known.values()], options.panel ?? "overview", options.since),
        (data) => ({ command, data })
      )
    case "backup":
      return Effect.map(externalReports, (data) => ({ command, data }))
  }
})

const snapshot = Effect.fnUntraced(
  function*(
    device: typeof devices.$inferSelect & { readonly owner: OwnerId },
    command: Exclude<typeof TerminalSubcommand.Type, Deferred>,
    { known, app, catalog }: Scope,
    options: typeof TerminalOptions.Type
  ) {
    const request = yield* RequestContext

    const tx = yield* CurrentTransaction
    const owner = device.owner
    const principal = { owner, apps: request.apps, trace: request.traceId, fresh: false }

    switch (command) {
      case "whoami":
        return {
          command,
          data: { owner, device: device.id, label: device.label, expires: device.expires, actions: device.actions }
        }
      case "logout":
        yield* tx.update(devices).set({ revoked: true, tokenDigest: null }).where(eq(devices.id, device.id))
        yield* audit("terminal.logout", device.id)

        return { command, data: { revoked: true as const } }
      case "apps":
        return { command, data: [...catalog, ...(yield* installedApplications)] }
      case "jobs":
        return {
          command,
          data: yield* tx.select({
            id: runs.id,
            app: runs.app,
            job: runs.job,
            status: runs.status,
            updated: runs.updated
          }).from(runs)
            .where(app ? eq(runs.app, app) : undefined)
            .orderBy(desc(runs.updated))
            .limit(100)
        }
      case "storage":
        return {
          command,
          data: yield* Effect.forEach(
            [...known].filter(([, key]) => app === undefined || key === app),
            Effect.fnUntraced(function*([name, key]) {
              return { app: name, ...yield* usage(tx, key, owner) }
            })
          )
        }
      case "workflows":
        return {
          command,
          data: yield* tx.select({
            app: runs.app,
            job: runs.job,
            version: runs.version,
            executions: count(),
            updated: max(runs.updated)
          }).from(runs).groupBy(runs.app, runs.job, runs.version).orderBy(desc(max(runs.updated))).limit(100)
        }
      case "schedules":
        return {
          command,
          data: yield* tx.select({
            id: schedules.id,
            app: schedules.app,
            job: schedules.job,
            nextAt: schedules.nextAt,
            paused: schedules.paused
          }).from(schedules).where(and(
            inArray(schedules.owner, [owner, "system"]),
            eq(schedules.deleted, false)
          )).orderBy(schedules.nextAt).limit(100)
        }
      case "connections":
        return {
          command,
          data: yield* tx.select({
            id: connections.id,
            provider: connections.provider,
            label: connections.label,
            state: connections.state,
            health: connections.health,
            checked: connections.checked
          }).from(connections).where(eq(connections.owner, owner)).orderBy(connections.label).limit(100)
        }
      case "machines":
        return { command, data: yield* tx.select().from(machines).limit(100) }
      case "telemetry":
        return { command, data: { provider: (yield* TelemetryConfig).provider } }
      case "providers":
        return { command, data: yield* Connections.list(principal) }
      case "models":
        return {
          command,
          data: (yield* Models.list(principal)).map(({ name, model, provider, revision, enabled, roles, modes }) => ({
            name,
            model,
            provider,
            revision,
            enabled,
            roles,
            modes
          }))
        }
      case "budgets":
        return { command, data: (yield* Budgets.list(principal)).map(({ id, config }) => ({ id, ...config })) }
      case "usage": {
        const { from, to } = yield* interval(options.since ?? "24h")

        return { command, data: yield* Reports.costs(principal, from, to, app) }
      }
      case "agents":
        return {
          command,
          data: yield* tx.select({
            id: definitions.id,
            revision: definitions.revision,
            app: definitions.app,
            created: definitions.created
          }).from(definitions).where(and(
            eq(definitions.owner, owner),
            eq(definitions.environment, yield* deployment),
            eq(definitions.active, true)
          )).orderBy(desc(definitions.created)).limit(100)
        }
      case "agent-runs":
        return {
          command,
          data: yield* tx.select({
            id: agentRuns.id,
            app: agentRuns.app,
            agent: agentRuns.agent,
            status: agentRuns.status,
            updated: agentRuns.updated
          }).from(agentRuns).where(and(
            eq(agentRuns.owner, owner),
            eq(agentRuns.environment, yield* deployment)
          )).orderBy(desc(agentRuns.updated)).limit(100)
        }
      case "mcp":
        return {
          command,
          data: yield* tx.select({
            id: clients.id,
            name: clients.name,
            expires: clients.expires,
            revoked: clients.revoked
          }).from(clients).where(eq(clients.owner, owner)).orderBy(desc(clients.created)).limit(100)
        }
      case "clients":
        return {
          command,
          data: yield* tx.select({
            id: devices.id,
            app: devices.app,
            kind: devices.kind,
            expires: devices.expires,
            revoked: devices.revoked
          }).from(devices).where(eq(devices.owner, owner))
        }
      case "invites":
        return {
          command,
          data: yield* tx.select({
            id: invitations.id,
            app: invitations.app,
            expires: invitations.expires,
            revoked: invitations.revoked
          }).from(invitations).where(eq(invitations.owner, owner))
        }
      case "shares":
        return {
          command,
          data: yield* tx.select({
            id: shares.id,
            app: shares.app,
            expires: shares.expiresAt,
            revoked: shares.revokedAt
          }).from(shares)
        }
      case "bindings":
        return {
          command,
          data: yield* tx.select({
            id: bindings.id,
            app: bindings.app,
            revision: bindings.revision,
            active: bindings.active
          }).from(bindings).where(eq(bindings.owner, owner))
        }
    }
  }
)
