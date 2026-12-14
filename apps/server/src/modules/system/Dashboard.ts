/**
 * Bounded owner views. Keep proofs, account handles and file contents out of summary responses.
 * @stability unstable
 * @since 0.0.1
 */
import { dashboard } from "@envoyos/api/Dashboard"
import { listActive, visible } from "@envoyos/applications/Registry"
import { installations } from "@envoyos/applications/Schema"
import { deviceAccess } from "@envoyos/identity/access/Devices"
import { invitationAccess } from "@envoyos/identity/access/Invitations"
import { devices, invitations } from "@envoyos/identity/access/Schema"
import { denied } from "@envoyos/identity/Contract"
import { events, families, vault } from "@envoyos/identity/Schema"
import { inbox } from "@envoyos/notifications/Schema"
import { shares } from "@envoyos/sharing/Schema"
import { sharing } from "@envoyos/sharing/Shares"
import { objects, uploads } from "@envoyos/storage/uploads/Schema"
import { machines } from "@envoyos/workflows/machines/Schema"
import { approvals, runs } from "@envoyos/workflows/Schema"
import { and, count, desc, eq, gt, isNull, lt, sql, sum } from "drizzle-orm"
import { Effect } from "effect"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import { session } from "../identity/BrowserSession.ts"
import { failure } from "./Access.ts"

/**
 * Require the system owner for each request and fresh proof for access changes.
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
      home: () =>
        session(apps, "system", (call) => Effect.gen(function*() {
          if (!call.actor) return yield* denied

          const { tx, now, actor } = call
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
              ...(yield* listActive(call)).filter((row) => row.release.manifest.surfaces?.includes("web")).map(
                (row) => ({
                  id: row.slug,
                  name: visible(row).name,
                  host: new URL(row.origin).host,
                  ...(row.release.manifest.icon ? { icon: row.release.manifest.icon } : {}),
                  origin: row.origin
                })
              )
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
        })).pipe(Effect.catch(failure)),

      runOrigin: ({ params }) =>
        session(apps, "system", (call) => Effect.gen(function*() {
          return yield* call.tx.select({ id: runs.id, trace: runs.originatingSpan }).from(runs).where(
            eq(runs.id, params.id)
          ).limit(1)
        })).pipe(Effect.catch(failure)),

      inventory: ({ params, query }) =>
        session(apps, "system", (call) => Effect.gen(function*() {
          if (!call.actor) return yield* denied

          const { tx, actor } = call
          const cursor = query.before
          switch (params.section) {
            case "sessions":
              return yield* tx.select({
                id: families.id,
                kind: families.kind,
                verified: families.verified,
                expires: families.expires
              }).from(families)
                .where(
                  and(
                    eq(families.subject, actor.id),
                    gt(families.expires, call.now),
                    cursor ? lt(families.id, cursor) : undefined
                  )
                ).orderBy(desc(families.id)).limit(50)
            case "devices":
              return yield* tx.select({
                id: devices.id,
                name: devices.label,
                kind: devices.kind,
                app: devices.app,
                actions: devices.actions,
                expires: devices.expires,
                lastUse: devices.lastUse,
                revoked: devices.revoked
              })
                .from(devices).where(and(eq(devices.owner, actor.id), cursor ? lt(devices.id, cursor) : undefined))
                .orderBy(desc(devices.id)).limit(50)
            case "guests":
              return yield* tx.select({
                id: invitations.id,
                name: invitations.label,
                app: sql<string>`coalesce(${installations.slug}, ${invitations.app})`,
                demo: sql<boolean>`${invitations.app} in ('alpha', 'beta')`,
                role: invitations.role,
                guest: invitations.guestId,
                expires: invitations.expires,
                confirmed: invitations.confirmed,
                revoked: invitations.revoked
              })
                .from(invitations).leftJoin(installations, sql`${installations.id}::text = ${invitations.app}`).where(
                  and(eq(invitations.owner, actor.id), cursor ? lt(invitations.id, cursor) : undefined)
                ).orderBy(desc(invitations.id)).limit(50)
            case "credentials":
              return yield* tx.select({
                id: vault.id,
                service: vault.service,
                purpose: vault.purpose,
                version: vault.version,
                suspended: vault.suspended
              }).from(vault)
                .where(and(eq(vault.owner, actor.id), cursor ? lt(vault.id, cursor) : undefined)).orderBy(
                  desc(vault.id)
                ).limit(50)
            case "shares":
              return yield* tx.select({
                id: shares.id,
                app: shares.app,
                audience: shares.audience,
                resource: shares.resourceType,
                actions: shares.actions,
                uses: shares.uses,
                expires: shares.expiresAt,
                revoked: shares.revokedAt
              })
                .from(shares).where(cursor ? lt(shares.id, cursor) : undefined).orderBy(desc(shares.id)).limit(50)
            case "audit":
              return yield* tx.select({
                id: events.id,
                action: events.action,
                decision: events.decision,
                at: events.at,
                trace: events.trace
              }).from(events).orderBy(desc(events.at)).limit(100)
            case "storage":
              return yield* tx.select({ app: objects.app, objects: count(), bytes: sum(objects.bytes).mapWith(Number) })
                .from(objects).where(isNull(objects.deletedAt)).groupBy(objects.app).limit(100)
            case "uploads":
              return yield* tx.select({
                id: uploads.id,
                app: uploads.app,
                bytes: uploads.bytes,
                state: uploads.state,
                created: uploads.createdAt,
                expires: uploads.expiresAt
              }).from(uploads).where(eq(uploads.state, "pending")).orderBy(desc(uploads.createdAt)).limit(100)
          }
        })).pipe(Effect.catch(failure)),

      changeAccess: ({ params, payload }) =>
        session(apps, "system", (call) => Effect.gen(function*() {
          if (!call.actor?.fresh) return yield* denied

          if (payload.action === "revoke") yield* deviceAccess(call, "revoke", params)
          else if (payload.action === "unpublish") {
            yield* sharing(call, "share-revoke", params, () => Effect.succeed(undefined))
          } else yield* invitationAccess(call, payload.action, params)

          return params
        })).pipe(Effect.catch(failure))
    })
  )

  return { group: dashboard, layer }
}
