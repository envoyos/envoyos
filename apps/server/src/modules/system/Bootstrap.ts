/**
 * Resolve a system surface in one transaction. No external providers. Console also gets the shell's first reads
 * and Home the desktop's.
 * @stability unstable
 * @since 0.0.1
 */
import * as Connections from "@envoyos/ai/Connections"
import { SystemBootstrap } from "@envoyos/api/Bootstrap"
import type { ConsoleShell } from "@envoyos/api/Overview"
import { SessionActor } from "@envoyos/api/Security"
import { guestLauncher } from "@envoyos/applications/Access"
import { inventory } from "@envoyos/applications/Registry"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { CurrentTransaction } from "@envoyos/database/Database"
import { invitations } from "@envoyos/identity/access/Schema"
import { CurrentActor, RequestContext } from "@envoyos/identity/Contract"
import { recordUse } from "@envoyos/identity/SessionActivity"
import { appCookie } from "@envoyos/identity/Sessions"
import * as Inbox from "@envoyos/notifications/Inbox"
import { ongoingAccess } from "@envoyos/protocol/IdentityInvitations"
import { Forbidden } from "@envoyos/sdk/Errors"
import { readUncached } from "@envoyos/settings/Settings"
import { desc, or } from "drizzle-orm"
import { Effect, Option, Schema } from "effect"
import { HttpServerRequest } from "effect/http"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import { currentOwner, transact } from "../../platform/http/Request.ts"
import { deviceCookie } from "../identity/BrowserSession.ts"
import { renewCookie } from "../identity/HomeSession.ts"
import { scopedPrincipal } from "../integrations/Principal.ts"
import { readRecord } from "../setup/Record.ts"
import { currentGrant } from "../workspace/Providers.ts"
import { homeSummary } from "./HomeSummary.ts"
import { installedApplications } from "./http.ts"

const launcher = Effect.fnUntraced(function*(config: ServerConfig) {
  const tx = yield* CurrentTransaction
  const actor = yield* CurrentActor
  const { now } = yield* RequestContext

  if (actor?.kind !== "guest") return yield* new Forbidden()
  const guestApps: Array<NonNullable<SystemBootstrap["guestApps"]>[number]> = []
  const versions: Array<string> = []

  // One read for every configured app: the latest current grant of each.
  const grants = config.apps.length === 0 ? [] : yield* tx.selectDistinctOn([invitations.app], {
    app: invitations.app,
    id: invitations.id,
    expires: invitations.expires,
    role: invitations.role
  }).from(invitations).where(or(...config.apps.map((app) => currentGrant(app.id, actor.id, now)))).orderBy(
    invitations.app,
    desc(invitations.expires),
    invitations.id
  )

  for (const app of config.apps) {
    const demo = grants.find((grant) => grant.app === app.id)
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
 * Reads what the Console shell shows on every page, each as its own endpoint returns it, so the shell makes no
 * requests on launch. Only the owner opens Console.
 *
 * @internal
 */
export const consoleShell = Effect.fnUntraced(function*(config: ServerConfig, apps: ReadonlyArray<string>) {
  const owner = yield* currentOwner
  const { count } = yield* Inbox.unread(owner.id)
  const providers = yield* Connections.list(yield* scopedPrincipal(apps))

  const applications = [...config.apps, ...yield* installedApplications]
  const installations = yield* inventory()

  return { unread: count, providers, applications, installations } satisfies ConsoleShell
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

  yield* renewCookie(appCookie("system"), actor)

  return yield* transact(
    apps,
    Effect.gen(function*() {
      yield* recordUse(request.cookies[appCookie("system")], request.headers["user-agent"] ?? "")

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
      if (surface === "console") return { ...launch, shell: yield* consoleShell(config, apps) }

      // The first-run setup opens instead of the desktop.
      if ((yield* readRecord).open) return { ...launch, setup: true as const }

      return { ...launch, desktop: yield* homeSummary(config) }
    })
  )
})
