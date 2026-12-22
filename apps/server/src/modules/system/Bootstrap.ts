/**
 * Resolve a system surface in one transaction. No external providers or full inventories.
 * @stability unstable
 * @since 0.0.1
 */
import { SystemBootstrap } from "@envoyos/api/Bootstrap"
import { SessionActor } from "@envoyos/api/Security"
import { guestLauncher } from "@envoyos/applications/Registry"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { CurrentTransaction } from "@envoyos/database/Database"
import { invitations } from "@envoyos/identity/access/Schema"
import { CurrentActor, RequestContext } from "@envoyos/identity/Contract"
import { ongoingAccess } from "@envoyos/protocol/IdentityInvitations"
import { Forbidden } from "@envoyos/sdk/Errors"
import { readUncached } from "@envoyos/settings/Settings"
import { desc } from "drizzle-orm"
import { Effect, Option, Schema } from "effect"
import { HttpServerRequest } from "effect/http"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import { transact } from "../../platform/http/Request.ts"
import { deviceCookie } from "../identity/BrowserSession.ts"
import { currentGrant } from "../workspace/Providers.ts"

const launcher = Effect.fnUntraced(function*(config: ServerConfig) {
  const tx = yield* CurrentTransaction
  const actor = yield* CurrentActor
  const { now } = yield* RequestContext

  if (actor?.kind !== "guest") return yield* new Forbidden()
  const guestApps: Array<NonNullable<SystemBootstrap["guestApps"]>[number]> = []
  const versions: Array<string> = []

  for (const app of config.apps) {
    const [demo] = yield* tx.select({ id: invitations.id, expires: invitations.expires, role: invitations.role })
      .from(invitations).where(currentGrant(app.id, actor.id, now)).orderBy(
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

  for (const { version, expires, ...entry } of yield* guestLauncher()) {
    versions.push(version)
    guestApps.push({ ...entry, expires: expires === ongoingAccess ? null : expires })
  }

  return { guestApps, revision: sha256Base64Url(JSON.stringify([config.revision, versions])) }
})

const displayDocument = Schema.Struct({
  version: Schema.Literal(1),
  values: SystemBootstrap.fields.display.fields.values
})
const hourCycleOf = Schema.decodeUnknownOption(SystemBootstrap.fields.format.fields.hourCycle)

/**
 * Reads the display preferences of `surface` and the owner's clock choice, which Home's `time.hourCycle` preference
 * holds for both surfaces. An absent or invalid choice is the 24-hour clock.
 *
 * @internal
 */
export const launchDisplay = Effect.fnUntraced(function*(device: string, surface: "home" | "console") {
  const record = yield* readUncached("system", device, "ui." + surface)
  const { values } = yield* Schema.decodeUnknownEffect(displayDocument)(record.value)
  const home = surface === "home" ? values : (yield* Schema.decodeUnknownEffect(displayDocument)(
    (yield* readUncached("system", device, "ui.home")).value
  )).values
  return {
    display: { revision: record.revision, values },
    format: { hourCycle: Option.getOrElse(hourCycleOf(home["time.hourCycle"]), () => "h23" as const) }
  }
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
  const { csrf, ...actor } = yield* SessionActor
  if (actor.kind !== "owner" && surface === "console") return yield* new Forbidden()

  return yield* transact(
    apps,
    Effect.gen(function*() {
      const launch = {
        version: 1 as const,
        actor,
        csrf,
        origin: config.branding.origins.api,
        grants: [surface],
        revision: config.revision,
        ...yield* launchDisplay(request.cookies[deviceCookie] ?? "", surface)
      }
      if (actor.kind === "guest") return { ...launch, ...yield* launcher(config) }

      return launch
    })
  )
})
