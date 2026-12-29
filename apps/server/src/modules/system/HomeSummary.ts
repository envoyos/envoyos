/**
 * What Home's desktop shows: its apps, the newest inbox, runs and approvals, and the owner's machines.
 * @stability unstable
 * @since 0.0.1
 */
import type { HomeSummary } from "@envoyos/api/Dashboard"
import { listActive, visible } from "@envoyos/applications/Registry"
import { CurrentTransaction } from "@envoyos/database/Database"
import { devices } from "@envoyos/identity/access/Schema"
import { RequestContext } from "@envoyos/identity/Contract"
import { inbox } from "@envoyos/notifications/Schema"
import { machines } from "@envoyos/workflows/machines/Schema"
import { approvals, runs } from "@envoyos/workflows/Schema"
import { and, desc, eq, gt, isNull } from "drizzle-orm"
import { Effect } from "effect"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import { currentOwner } from "../../platform/http/Request.ts"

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
 * Reads the owner's Home summary. Proofs, account handles and file contents stay out of it.
 * @internal
 */
export const homeSummary = Effect.fnUntraced(function*(config: ServerConfig) {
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
  } satisfies typeof HomeSummary.Type
})
