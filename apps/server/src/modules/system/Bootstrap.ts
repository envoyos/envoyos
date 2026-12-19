/**
 * Resolve a system surface in one transaction. No external providers or full inventories.
 * @stability unstable
 * @since 0.0.1
 */
import { SystemBootstrap } from "@envoyos/api/Dashboard"
import { CurrentActor } from "@envoyos/api/Security"
import { guestLauncher } from "@envoyos/applications/Registry"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { invitations } from "@envoyos/identity/access/Schema"
import type { Call } from "@envoyos/identity/Contract"
import { Forbidden } from "@envoyos/sdk/Errors"
import { readUncached } from "@envoyos/settings/Settings"
import { desc } from "drizzle-orm"
import { Effect, Schema } from "effect"
import { HttpServerRequest } from "effect/http"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import { transact } from "../../platform/http/Call.ts"
import { deviceCookie } from "../identity/BrowserSession.ts"
import { currentGrant } from "../workspace/Providers.ts"

const launcher = Effect.fnUntraced(function*(config: ServerConfig, call: Call) {
  if (call.actor?.kind !== "guest") return yield* new Forbidden()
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

/**
 * Reads the startup state of a surface for the actor that `MemberSession` resolved. Only the owner may open Console.
 *
 * @internal
 */
export const bootstrap = Effect.fn("Workspace.bootstrap")(function*(
  config: ServerConfig,
  apps: ReadonlyArray<string>,
  surface: "home" | "console"
) {
  const request = yield* HttpServerRequest.HttpServerRequest
  const { csrf, ...actor } = yield* CurrentActor
  if (actor.kind !== "owner" && surface === "console") return yield* new Forbidden()

  return yield* transact(apps, (call) => Effect.gen(function*() {
    const record = yield* readUncached(call, "system", request.cookies[deviceCookie] ?? "", "ui." + surface)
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
    if (actor.kind === "guest") return { ...launch, ...yield* launcher(config, call) }

    return launch
  }))
})
