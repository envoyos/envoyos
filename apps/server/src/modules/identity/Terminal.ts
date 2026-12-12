/**
 * Read-only operator snapshots for explicitly paired system terminals.
 * @stability unstable
 * @since 0.0.1
 */
import { devices, invitations } from "@envoyos/identity/access/Schema"
import { audit, type Call, denied, digest } from "@envoyos/identity/Contract"
import { bindings } from "@envoyos/integrations/Schema"
import type { Application } from "@envoyos/protocol/Application"
import { points } from "@envoyos/recovery/Schema"
import { shares } from "@envoyos/sharing/Schema"
import * as Diagnostics from "@envoyos/telemetry/operations/Diagnostics"
import { machines } from "@envoyos/workflows/machines/Schema"
import { runs } from "@envoyos/workflows/Schema"
import { and, desc, eq, gt } from "drizzle-orm"
import { Effect } from "effect"

/**
 * Project only safe columns. The only write a paired terminal can request is self-revocation.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const terminal = Effect.fnUntraced(
  function*(call: Call, authorization: string | undefined, operation: unknown, apps: ReadonlyArray<Application>) {
    const token = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(authorization ?? "")?.[1]
    if (!token) return yield* denied

    const { tx } = call
    const [device] = yield* tx.select().from(devices).where(and(
      eq(devices.tokenDigest, digest(token)),
      eq(devices.kind, "terminal"),
      eq(devices.app, "system"),
      eq(devices.revoked, false),
      gt(devices.expires, call.now)
    )).for("update")

    if (!device?.owner || !device.actions.includes("inspect")) return yield* denied

    const owner = device.owner

    switch (operation) {
      case "logout":
        yield* tx.update(devices).set({ revoked: true, tokenDigest: null }).where(eq(devices.id, device.id))
        yield* audit(call, "terminal.logout", device.id)

        return { revoked: true }
      case "apps":
        return apps
      case "jobs":
        return yield* tx.select({
          id: runs.id,
          app: runs.app,
          job: runs.job,
          status: runs.status,
          updated: runs.updated
        }).from(runs).orderBy(desc(runs.updated)).limit(100)
      case "machines":
        return yield* tx.select().from(machines).limit(100)
      case "backup":
        return yield* tx.select({
          id: points.id,
          started: points.started,
          state: points.state,
          verified: points.verified
        }).from(points).orderBy(desc(points.started)).limit(10)
      case "logs":
        return (yield* Diagnostics.read({ kind: "logs", app: undefined, level: undefined })).rows
      case "clients":
        return yield* tx.select({
          id: devices.id,
          app: devices.app,
          kind: devices.kind,
          expires: devices.expires,
          revoked: devices.revoked
        }).from(devices).where(eq(devices.owner, owner))
      case "invites":
        return yield* tx.select({
          id: invitations.id,
          app: invitations.app,
          expires: invitations.expires,
          revoked: invitations.revoked
        }).from(invitations).where(eq(invitations.owner, owner))
      case "shares":
        return yield* tx.select({
          id: shares.id,
          app: shares.app,
          expires: shares.expiresAt,
          revoked: shares.revokedAt
        }).from(shares)
      case "bindings":
        return yield* tx.select({
          id: bindings.id,
          app: bindings.app,
          revision: bindings.revision,
          active: bindings.active
        }).from(bindings).where(eq(bindings.owner, owner))
      default:
        return yield* denied
    }
  }
)
