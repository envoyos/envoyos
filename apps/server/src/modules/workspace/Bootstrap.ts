/**
 * Resolve a system surface in one transaction. No external providers or full inventories.
 * @stability unstable
 * @since 0.0.1
 */
import { SystemBootstrap } from "@envoyos/api/Dashboard"
import { guestLauncher } from "@envoyos/applications/Registry"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { Database } from "@envoyos/database/Database"
import { invitations } from "@envoyos/identity/access/Schema"
import { type Call, denied } from "@envoyos/identity/Contract"
import { appCookie } from "@envoyos/identity/Sessions"
import { inbox } from "@envoyos/notifications/Schema"
import { readUncached } from "@envoyos/settings/Settings"
import { desc, eq } from "drizzle-orm"
import { Effect, Schema } from "effect"
import { HttpServerRequest, HttpServerResponse } from "effect/http"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import { context, deviceCookie, verifiedSession } from "../identity/BrowserSession.ts"

import { currentGrant } from "./Providers.ts"

const launcher = Effect.fnUntraced(function*(config: ServerConfig, call: Call) {
  if (call.actor?.kind !== "guest") return yield* denied
  const guestApps: Array<NonNullable<SystemBootstrap["guestApps"]>[number]> = []
  const versions: Array<string> = []

  for (const app of config.apps) {
    const [demo] = yield* call.tx.select({ id: invitations.id, expires: invitations.expires, role: invitations.role })
      .from(invitations).where(currentGrant(app.id, call.actor.id, call.now)).orderBy(
        desc(invitations.expires),
        invitations.id
      ).limit(1)
    if (!demo) continue
    versions.push(demo.id)
    guestApps.push({
      id: app.id,
      name: app.name,
      href: config.branding.origins.api + "/" + app.id + "/login",
      tester: demo.role === "tester",
      expires: demo.expires
    })
  }

  for (const { version, expires, ...entry } of yield* guestLauncher(call)) {
    versions.push(version)
    guestApps.push({ ...entry, expires: expires === 253402300799999 ? null : expires })
  }

  return { guestApps, revision: sha256Base64Url(JSON.stringify([config.revision, versions])) }
})

/** @internal */
export const bootstrap = Effect.fn("Workspace.bootstrap")(function*(
  config: ServerConfig,
  apps: ReadonlyArray<string>,
  surface: "home" | "console"
) {
  const request = yield* HttpServerRequest.HttpServerRequest
  if (!request.cookies[appCookie("system")]) return yield* denied

  const db = yield* Database
  return yield* db.transaction((tx) => Effect.gen(function*() {
    const call = yield* context(tx, request, apps)
    const { actor, csrf } = yield* verifiedSession(call, request, "system")
    if (actor.kind !== "owner" && surface === "console") {
      return HttpServerResponse.jsonUnsafe({ _tag: "Forbidden" }, { status: 403 })
    }

    const record = yield* readUncached(
      { ...call, actor },
      "system",
      request.cookies[deviceCookie] ?? "",
      "ui." + surface
    )
    const { values } = yield* Schema.decodeUnknownEffect(Schema.Struct({
      version: Schema.Literal(1),
      values: SystemBootstrap.fields.display.fields.values
    }))(record.value)

    const launch = {
      version: 1 as const,
      actor,
      csrf,
      installation: config.branding.origins.api,
      grants: [surface],
      revision: config.revision,
      display: { revision: record.revision, values }
    }
    if (actor.kind === "guest") return { ...launch, ...yield* launcher(config, { ...call, actor }) }
    if (surface === "home") return launch

    // inbox_page bounds the work even on installations with years of history.
    const items = yield* tx.select({ updated: inbox.updated, read: inbox.read })
      .from(inbox).where(eq(inbox.owner, actor.id)).orderBy(desc(inbox.updated), desc(inbox.id)).limit(12)

    return {
      ...launch,
      summary: {
        sampledAt: call.now,
        latestAt: items[0]?.updated ?? null,
        recent: items.length,
        unread: items.filter((item) => item.read === null).length
      }
    }
  }))
})
