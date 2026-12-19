/**
 * Bounded owner views. Keep proofs, account handles and file contents out of summary responses.
 * @stability unstable
 * @since 0.0.1
 */
import { dashboard, dashboardBootstrap } from "@envoyos/api/Dashboard"
import { CurrentActor } from "@envoyos/api/Security"
import { Conflict, listActive, visible } from "@envoyos/applications/Registry"
import { deviceAccess } from "@envoyos/identity/access/Devices"
import { invitationAccess } from "@envoyos/identity/access/Invitations"
import { devices, invitations } from "@envoyos/identity/access/Schema"
import { audit, type Call } from "@envoyos/identity/Contract"
import { inbox } from "@envoyos/notifications/Schema"
import { Missing } from "@envoyos/sdk/Errors"
import { sharing } from "@envoyos/sharing/Shares"
import { placementStatus, releaseStorage, requestPlacement } from "@envoyos/storage/maintenance/Placement"
import { machines } from "@envoyos/workflows/machines/Schema"
import { approvals, runs } from "@envoyos/workflows/Schema"
import { and, desc, eq, gt, isNull } from "drizzle-orm"
import { Effect } from "effect"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import { transact } from "../../platform/http/Call.ts"
import * as Failure from "../../platform/http/Failure.ts"
import { storageInventory } from "../storage/Inventory.ts"
import { accessInventory } from "./AccessInventory.ts"
import { bootstrap } from "./Bootstrap.ts"
import { widgetResult } from "./Widgets.ts"

const failure = Failure.declare((error) => Failure.registry(error) ?? Failure.job(error))

/** @internal */
export const homeApps = Effect.fnUntraced(function*(call: Call) {
  const rows = yield* listActive(call)

  return rows.filter((row) => row.release.manifest.surfaces?.includes("web")).map((row) => {
    const { desktop, icon } = row.release.manifest

    return {
      id: row.slug,
      ...(desktop?.widgets?.some((widget) => widget.kind === "live" && (widget.provider || widget.actions?.length))
        ? { installation: row.id, revision: row.revision }
        : {}),
      name: visible(row).name,
      host: new URL(row.origin).host,
      ...(icon ? { icon } : {}),
      ...(desktop ? { desktop } : {}),
      origin: row.origin
    }
  })
})

/**
 * Reads the startup state of Home or Console for the owner or a Home guest.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export function dashboardBootstrapRoutes(config: ServerConfig) {
  const apps = config.apps.map((app) => app.id)

  const layer = HttpApiBuilder.group(
    HttpApi.make("workspace").add(dashboardBootstrap),
    "dashboardBootstrap",
    (handlers) => handlers.handle("bootstrap", ({ params }) => bootstrap(config, apps, params.surface).pipe(failure))
  )

  return { group: dashboardBootstrap, layer }
}

/**
 * Owner views. `OwnerSession` admits the request and `FreshSignIn` guards access and storage changes.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export function dashboardRoutes(config: ServerConfig) {
  const apps = config.apps.map((app) => app.id)

  const layer = HttpApiBuilder.group(
    HttpApi.make("workspace").add(dashboard),
    "dashboard",
    (handlers) => handlers.handleAll({
      widget: ({ payload }) => transact(apps, (call) => widgetResult(call, payload)).pipe(failure),
      home: () =>
        transact(apps, (call) => Effect.gen(function*() {
          const { tx, now } = call
          const actor = yield* CurrentActor
          const messages = yield* tx.select({
            id: inbox.id,
            app: inbox.app,
            content: inbox.content,
            updated: inbox.updated,
            read: inbox.read
          })
            .from(inbox).where(eq(inbox.owner, actor.id)).orderBy(desc(inbox.updated)).limit(12)

          const recent = yield* tx.select({
            id: runs.id,
            app: runs.app,
            title: runs.job,
            updated: runs.updated,
            status: runs.status
          })
            .from(runs).orderBy(desc(runs.updated)).limit(12)

          const pending = yield* tx.select({ id: approvals.id, app: runs.app, title: runs.job, updated: runs.updated })
            .from(approvals).innerJoin(runs, eq(approvals.run, runs.id))
            .where(and(isNull(approvals.decision), gt(approvals.expires, now), eq(approvals.approver, actor.id)))
            .orderBy(desc(runs.updated)).limit(12)

          const workers = yield* tx.select({
            id: machines.id,
            name: devices.label,
            heartbeat: machines.heartbeat,
            draining: machines.draining
          })
            .from(machines).innerJoin(devices, eq(devices.id, machines.id))
            .where(and(eq(devices.owner, actor.id), eq(devices.revoked, false))).limit(24)

          return {
            apps: [
              ...config.apps.filter((app) =>
                app.capabilities?.includes("web") || config.fixtures && ["alpha", "beta"].includes(app.id)
              ).map(({ id, name, host }) => ({ id, name, host: host + config.suffix })),
              ...yield* homeApps(call)
            ],
            inbox: messages.map(({ id, app, content, updated, read }) => ({
              id,
              app,
              title: content.title,
              updated,
              status: read === null ? "Unread" : "Read"
            })),
            runs: recent,
            approvals: pending.map((item) => ({ ...item, status: "Pending" })),
            machines: workers
          }
        })).pipe(failure),

      runOrigin: ({ params }) =>
        transact(
          apps,
          (call) =>
            call.tx.select({ id: runs.id, trace: runs.originatingSpan }).from(runs).where(eq(runs.id, params.id)).limit(
              1
            )
        ).pipe(failure),

      inventory: ({ params, query }) =>
        transact(apps, (call) => Effect.gen(function*() {
          if (params.section === "storage" || params.section === "uploads") {
            return yield* storageInventory(call, params.section)
          }

          return yield* accessInventory(call, params.section, query.before)
        })).pipe(failure),

      storagePlacement: () => transact(apps, (call) => placementStatus(call.tx, call.now)).pipe(failure),
      moveStorage: ({ payload }) =>
        transact(apps, (call) => Effect.gen(function*() {
          const { destination, revision } = payload
          if (destination === "release") yield* releaseStorage(call.tx, call.now, revision)
          else yield* requestPlacement(call.tx, revision, destination, call.now)

          yield* audit(call, "storage.placement." + destination, "files")

          return { ok: true }
        })).pipe(failure),
      changeAccess: ({ params, payload }) =>
        transact(apps, (call) => Effect.gen(function*() {
          const { id } = yield* CurrentActor

          // The owner is already authenticated, so a refusal from these lookups means the record is not theirs.
          if (payload.action === "revoke") {
            yield* deviceAccess(call, "revoke", params).pipe(Effect.catchTag("Unauthorized", () => new Missing()))
          } else if (payload.action === "unpublish") {
            yield* sharing(call, "share-revoke", params, () => Effect.succeed(undefined)).pipe(
              Effect.catchTag("Unauthorized", () => new Missing())
            )
          } else {
            const { action, ...input } = payload
            if (payload.action === "disable" || payload.action === "confirm") {
              const [claimed] = yield* call.tx.select({ id: invitations.id }).from(invitations).where(and(
                eq(invitations.owner, id),
                eq(invitations.id, params.id),
                eq(invitations.guestId, payload.guestId)
              ))
              if (!claimed) return yield* new Conflict()
            }
            const context = action === "confirm" ? { ...call, installed: yield* listActive(call) } : call

            yield* invitationAccess(context, action, { ...params, ...input }).pipe(
              Effect.catchTag("Unauthorized", () => new Conflict())
            )
          }

          return params
        })).pipe(failure)
    })
  )

  return { group: dashboard, layer }
}
