/**
 * Bounded owner views. Keep proofs, account handles and file contents out of summary responses.
 * @stability unstable
 * @since 0.0.1
 */
import { dashboard } from "@envoyos/api/Dashboard"
import { dashboardBootstrap } from "@envoyos/api/Overview"
import { Conflict, listActive, visible, withInstalled } from "@envoyos/applications/Registry"
import { CurrentTransaction } from "@envoyos/database/Database"
import { deviceAccess } from "@envoyos/identity/access/Devices"
import { invitationAccess } from "@envoyos/identity/access/Invitations"
import { devices, invitations } from "@envoyos/identity/access/Schema"
import { audit, RequestContext } from "@envoyos/identity/Contract"
import { endSession } from "@envoyos/identity/SessionActivity"
import { appCookie } from "@envoyos/identity/Sessions"
import { inbox } from "@envoyos/notifications/Schema"
import { Missing } from "@envoyos/sdk/Errors"
import { revokeShare } from "@envoyos/sharing/shares/Issue"
import { placementStatus, releaseStorage, requestPlacement } from "@envoyos/storage/maintenance/Placement"
import { machines } from "@envoyos/workflows/machines/Schema"
import { approvals, runs } from "@envoyos/workflows/Schema"
import { and, desc, eq, gt, isNull } from "drizzle-orm"
import { Effect } from "effect"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import * as Failure from "../../platform/http/Failure.ts"
import { currentOwner, transact } from "../../platform/http/Request.ts"
import { DemoRecords } from "../identity/DemoRecords.ts"
import { storagePage, uploadsPage } from "../storage/Inventory.ts"
import * as WorkflowsFailure from "../workflows/Failure.ts"
import {
  accessAudit,
  accessCredentials,
  accessDevices,
  accessGuests,
  accessSessions,
  accessShares
} from "./AccessInventory.ts"
import { bootstrap } from "./Bootstrap.ts"
import * as SystemFailure from "./Failure.ts"
import { widgetResult } from "./Widgets.ts"

const failure = Failure.declare((error) => SystemFailure.registry(error) ?? WorkflowsFailure.job(error))

/**
 * The active web apps shown on Home, with their desktop settings.
 * @internal
 */
export const homeApps = Effect.fnUntraced(function*() {
  const rows = yield* listActive()

  return rows.filter((row) => row.release.manifest.surfaces?.includes("web")).map((row) => {
    const { desktop, icon } = row.release.manifest

    return {
      id: row.slug,
      manifest: row.release.manifest.id,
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
      widget: ({ payload }) => transact(apps, widgetResult(payload)).pipe(failure),
      home: () =>
        transact(
          apps,
          Effect.gen(function*() {
            const tx = yield* CurrentTransaction
            const { now } = yield* RequestContext
            const actor = yield* currentOwner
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

            const pending = yield* tx.select({
              id: approvals.id,
              app: runs.app,
              title: runs.job,
              updated: runs.updated
            })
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
                ...config.apps.map(({ id, name, host }) => ({ id, name, host: host + config.suffix })),
                ...yield* homeApps()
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
          })
        ).pipe(failure),

      runOrigin: ({ params }) =>
        transact(
          apps,
          Effect.gen(function*() {
            const tx = yield* CurrentTransaction
            return yield* tx.select({ id: runs.id, trace: runs.originatingSpan }).from(runs).where(
              eq(runs.id, params.id)
            ).limit(
              1
            )
          })
        ).pipe(failure),

      storage: ({ query }) => transact(apps, storagePage(query.before)).pipe(failure),
      uploads: ({ query }) => transact(apps, uploadsPage(query.before)).pipe(failure),

      storagePlacement: () =>
        transact(
          apps,
          Effect.gen(function*() {
            const tx = yield* CurrentTransaction
            const { now } = yield* RequestContext
            return yield* placementStatus(tx, now)
          })
        ).pipe(failure),
      moveStorage: ({ payload }) =>
        transact(
          apps,
          Effect.gen(function*() {
            const tx = yield* CurrentTransaction
            const { now } = yield* RequestContext
            const { destination, revision } = payload
            if (destination === "release") yield* releaseStorage(tx, now, revision)
            else yield* requestPlacement(tx, revision, destination, now)

            yield* audit("storage.placement." + destination, "files")

            return { ok: true }
          })
        ).pipe(failure),
      changeAccess: ({ params, payload }) =>
        transact(
          apps,
          Effect.gen(function*() {
            const tx = yield* CurrentTransaction
            const { id } = yield* currentOwner

            // The owner is already authenticated, so a refusal from these lookups means the record is not theirs.
            if (payload.action === "revoke") {
              yield* deviceAccess("revoke", params).pipe(Effect.catchTag("Unauthorized", () => new Missing()))
            } else if (payload.action === "signOut") {
              yield* endSession(id, params.id)
            } else if (payload.action === "reset") {
              // Only a demo invitation keeps records, so production's empty store answers `Missing`.
              yield* (yield* DemoRecords).reset(params)
            } else if (payload.action === "unpublish") {
              yield* revokeShare(params).pipe(
                Effect.catchTag("Unauthorized", () => new Missing())
              )
            } else {
              const { action, ...input } = payload
              if (payload.action === "disable" || payload.action === "confirm") {
                const [claimed] = yield* tx.select({ id: invitations.id }).from(invitations).where(and(
                  eq(invitations.owner, id),
                  eq(invitations.id, params.id),
                  eq(invitations.guestId, payload.guestId)
                ))
                if (!claimed) return yield* new Conflict()
              }
              const settle = invitationAccess(action, { ...params, ...input })

              yield* (action === "confirm" ? withInstalled(settle) : settle).pipe(
                Effect.catchTag("Unauthorized", () => new Conflict())
              )
            }

            return params
          })
        ).pipe(failure),
      accessSessions: ({ query, request }) =>
        transact(apps, accessSessions(query.before, request.cookies[appCookie("system")])).pipe(failure),
      accessDevices: ({ query }) => transact(apps, accessDevices(query.before)).pipe(failure),
      accessGuests: ({ query }) => transact(apps, accessGuests(query.before)).pipe(failure),
      accessCredentials: ({ query }) => transact(apps, accessCredentials(query.before)).pipe(failure),
      accessShares: ({ query }) => transact(apps, accessShares(query.before)).pipe(failure),
      accessAudit: ({ query }) => transact(apps, accessAudit(query.before)).pipe(failure)
    })
  )

  return { group: dashboard, layer }
}
