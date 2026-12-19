/**
 * Preference resolution and permission-aware search.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { maintenance, publicSearch, workspaceGroup } from "@envoyos/api/Workspace"
import { ReadCache } from "@envoyos/cache/ReadCache"
import { opaqueToken } from "@envoyos/crypto/Random"
import { Database } from "@envoyos/database/Database"
import { invitations } from "@envoyos/identity/access/Schema"
import { type Call, denied, Unauthorized } from "@envoyos/identity/Contract"
import { search } from "@envoyos/search/Documents"
import { SearchError } from "@envoyos/search/Providers"
import { activate, diagnostics, rebuild } from "@envoyos/search/Rebuild"
import * as Settings from "@envoyos/settings/Settings"
import { desc } from "drizzle-orm"
import { Effect } from "effect"
import { HttpServerRequest, HttpServerResponse } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import { context, cookie, deviceCookie, session, verifiedSession } from "../identity/BrowserSession.ts"
import { infrastructure } from "./Infrastructure.ts"
import { InstallationConflict, installationStatus, requestInstallationChange } from "./Installation.ts"
import { installedProviders, rebuildSources, searchGrants } from "./InstalledSearch.ts"
import { currentGrant, providers } from "./Providers.ts"
import { publicFiles } from "./PublicFiles.ts"
import { changeCapability, changeQuota, changeSchedule, QuotaConflict, workloads } from "./Workloads.ts"

const failure = (error: unknown) => {
  const reject = (status: number, _tag: string) => Effect.succeed(HttpServerResponse.jsonUnsafe({ _tag }, { status }))
  if (error instanceof QuotaConflict || error instanceof InstallationConflict) return reject(409, "Conflict")
  if (error instanceof Unauthorized) return reject(401, "Unauthorized")
  if (error instanceof Settings.SettingsError && error.reason !== "Corrupt") {
    return error.reason === "Conflict" ? reject(409, "Conflict") : reject(400, "Invalid")
  }
  if (error instanceof SearchError) {
    return ["Busy", "Incomplete", "RegistryChanged"].includes(error.reason)
      ? reject(409, "Conflict")
      : reject(400, "Invalid")
  }
  return reject(503, "Unavailable")
}

/**
 * Recheck the search flags and session before disclosing an authorized resource.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const searchPolicy = Effect.fnUntraced(function*(apps: ReadonlyArray<string>, app: string) {
  return yield* session(
    apps,
    app,
    Effect.fnUntraced(function*(call, device) {
      const actor = call.actor
      if (!actor) return yield* denied
      const enabled: Array<string> = []
      const semanticApps: Array<string> = []
      for (const id of app === "system" ? apps : [app]) {
        if (!(yield* Settings.flag(call, id, device, "search.enabled"))) continue
        enabled.push(id)
        if (yield* Settings.flag(call, id, device, "search.semantic")) semanticApps.push(id)
      }

      let grantRevision = "owner"
      if (actor.kind === "guest") {
        const [grant] = yield* call.tx.select({ id: invitations.id }).from(invitations).where(
          currentGrant(app, actor.id, call.now)
        ).orderBy(desc(invitations.expires), invitations.id).limit(1)
        if (!grant) return yield* denied
        grantRevision = grant.id
      }
      return {
        enabled,
        installed: app === "system" && actor.kind === "owner" ? yield* searchGrants(call) : [],
        semanticApps,
        viewer: {
          audience: actor.kind,
          owner: actor.id,
          environment: actor.kind === "guest" ? "demo" : "private",
          grantRevision
        }
      }
    })
  )
})

/**
 * Builds scoped settings and search routes for one app or the system.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const workspace = (apps: ReadonlyArray<string>, app: string) => {
  const id = "workspace:" + app
  const group = workspaceGroup(id).prefix(`/${app}`)

  const setting = Effect.fnUntraced(
    function*<A, E, R>(work: (call: Call, device: string) => Effect.Effect<A, E, R>, mutation = false) {
      const request = yield* HttpServerRequest.HttpServerRequest
      const device = request.cookies[deviceCookie] ?? opaqueToken()
      // Settings permits only the actor's own ui.home key for a guest. Other system routes remain owner-only.
      const result = app === "system" ?
        yield* (yield* Database).transaction((tx) => Effect.gen(function*() {
          const call = yield* context(tx, request, apps)
          const { actor } = yield* verifiedSession(call, request, app)
          return yield* work({ ...call, actor }, device)
        })) :
        yield* session(apps, app, (call) => work(call, device))
      if (mutation) yield* Settings.invalidate(app)
      const response = HttpServerResponse.jsonUnsafe(result)
      return request.cookies[deviceCookie] ? response : response.pipe(cookie(deviceCookie, device, "365 days"))
    },
    Effect.catch(failure)
  )

  const layer = HttpApiBuilder.group(HttpApi.make("workspace").add(group), id, (h) => h.handleAll({
    read: ({ params }) => setting((call, device) => Settings.read(call, app, device, params.key)),
    write: ({ params, payload }) =>
      setting((call, device) => Settings.write(call, app, device, params.key, payload), true),
    reset: ({ params, payload }) =>
      setting((call, device) => Settings.reset(call, app, device, params.key, payload), true),
    find: Effect.fnUntraced(function*({ payload, request }) {
      const before = yield* searchPolicy(apps, app)
      const installed = before.installed.length ? yield* installedProviders : []

      const sources = providers(before.enabled).filter((p) =>
        before.viewer.audience === "guest" ? p.kind === "demo" : p.kind !== "demo" && p.kind !== "public-file"
      )
      const results = yield* search([...sources, ...installed], before.viewer, payload.query, {
        ...payload,
        semanticApps: [...before.semanticApps, ...installed.map((source) => source.app)]
      })
      const after = yield* searchPolicy(apps, app)
      if (JSON.stringify(before) !== JSON.stringify(after)) return yield* denied

      const proxy = app !== "system" && !request.headers.host.startsWith("api.")
      if (!proxy) return results
      return {
        ...results,
        items: results.items.map((item) => ({ ...item, link: "/api" + item.link.slice(app.length + 1) }))
      }
    }, Effect.catch(failure))
  }))
  return { group, layer }
}

/**
 * Builds owner-only cache and index maintenance operations.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const operations = (apps: ReadonlyArray<string>) => {
  const owner = <A, E, R>(work: Effect.Effect<A, E, R>) =>
    session(apps, "system", () => Effect.void).pipe(Effect.andThen(work), Effect.catch(failure))
  const layer = HttpApiBuilder.group(
    HttpApi.make("workspace").add(maintenance),
    "workspaceMaintenance",
    (h) => h.handleAll({
      installation: () => owner(installationStatus),
      requestChange: Effect.fnUntraced(
        function*({ payload }) {
          const fresh = yield* session(apps, "system", (call) => Effect.succeed(call.actor?.fresh === true))

          // Check and cancel never move the running release, so a stolen session gains nothing from them.
          if (!fresh && payload.action !== "check" && payload.action !== "cancel") {
            return HttpServerResponse.jsonUnsafe({ _tag: "FreshSignInRequired" }, { status: 403 })
          }

          return yield* requestInstallationChange(payload)
        },
        Effect.catch(failure)
      ),
      infrastructure: () => owner(infrastructure),
      workloads: () => session(apps, "system", (call) => workloads(call)).pipe(Effect.catch(failure)),
      capability: ({ payload }) =>
        session(apps, "system", (call) => changeCapability(call, payload)).pipe(Effect.catch(failure)),
      schedule: ({ payload }) =>
        session(apps, "system", (call) => changeSchedule(call, payload)).pipe(Effect.catch(failure)),
      quota: ({ payload }) => session(apps, "system", (call) => changeQuota(call, payload)).pipe(Effect.catch(failure)),
      cache: () => owner(Effect.flatMap(ReadCache, (c) => c.stats)),
      status: () => owner(diagnostics()),
      rebuild: ({ payload }) =>
        owner(
          rebuildSources(apps).pipe(
            Effect.flatMap((sources) => rebuild(sources, payload.model, payload.batch, payload.steps, payload.restart))
          )
        ),
      activate: ({ payload }) => owner(activate(payload.model))
    })
  )
  return { group: maintenance, layer }
}

/**
 * Rechecks public listing policy before returning file links on the share host.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const directory = (apps: ReadonlyArray<string>) => {
  const layer = HttpApiBuilder.group(
    HttpApi.make("workspace").add(publicSearch),
    "publicSearch",
    (h) =>
      h.handle(
        "published",
        Effect.fnUntraced(function*({ payload, request }) {
          const db = yield* Database
          const allowed = db.transaction((tx) => Effect.gen(function*() {
            const call = yield* context(tx, request, apps)
            return yield* Effect.filter(apps, (app) => Settings.publicSearchEnabled(call, app))
          }))

          const enabled = yield* allowed
          if (!enabled.length) return { items: [], count: 0 }
          const result = yield* search(
            enabled.map(publicFiles),
            { owner: "public", audience: "public", environment: "public", grantRevision: "published" },
            payload.query,
            { ...payload, semantic: false }
          )
          const current = yield* allowed
          if (result.items.some((item) => !current.includes(item.app))) return yield* denied
          return { ...result, items: result.items.map((item) => ({ ...item, link: "/#" + item.id })) }
        }, Effect.catch(failure))
      )
  )
  return { group: publicSearch, layer }
}
