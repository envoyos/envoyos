/**
 * Resolve a system surface in one transaction. No external providers or full inventories.
 * @stability unstable
 * @since 0.0.1
 */
import { SystemBootstrap } from "@envoyos/api/Dashboard"
import { Database } from "@envoyos/database/Database"
import { denied } from "@envoyos/identity/Contract"
import { appCookie } from "@envoyos/identity/Sessions"
import { inbox } from "@envoyos/notifications/Schema"
import { readUncached } from "@envoyos/settings/Settings"
import { desc, eq } from "drizzle-orm"
import { Effect, Schema } from "effect"
import { HttpServerRequest, HttpServerResponse } from "effect/http"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import { context, deviceCookie, verifiedSession } from "../identity/BrowserSession.ts"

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
    if (actor.kind !== "owner") return HttpServerResponse.jsonUnsafe({ _tag: "Forbidden" }, { status: 403 })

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
