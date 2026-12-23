/**
 * Preference resolution and permission-aware search.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { links } from "@envoyos/api/Links"
import { SessionActor } from "@envoyos/api/Security"
import { publicSearch, systemSettings, workspaceGroup, workspaceSearch } from "@envoyos/api/Settings"
import { workspaceMaintenance } from "@envoyos/api/Workspace"
import { ReadCache } from "@envoyos/cache/ReadCache"
import { opaqueToken } from "@envoyos/crypto/Random"
import { CurrentTransaction, Database } from "@envoyos/database/Database"
import { invitations } from "@envoyos/identity/access/Schema"
import { CurrentActor, RequestContext } from "@envoyos/identity/Contract"
import type { Application } from "@envoyos/protocol/Application"
import { Conflict, Forbidden, FreshSignInRequired, Invalid, Unauthorized } from "@envoyos/sdk/Errors"
import { parse } from "@envoyos/sdk/Resource"
import { search } from "@envoyos/search/Documents"
import { activate, add, coverage, retry } from "@envoyos/search/Models"
import { diagnostics, rebuild } from "@envoyos/search/Rebuild"
import { flags as evaluateFlags, publicSearchEnabled } from "@envoyos/settings/Flags"
import { read } from "@envoyos/settings/Settings"
import { reset, write } from "@envoyos/settings/Writes"
import { desc } from "drizzle-orm"
import { Effect, Option } from "effect"
import { HttpEffect, HttpServerRequest } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import * as Failure from "../../platform/http/Failure.ts"
import { context, transact } from "../../platform/http/Request.ts"
import { cookie, deviceCookie, session } from "../identity/BrowserSession.ts"
import { changeRetention, retentionStatus } from "../retention/Http.ts"
import * as WorkflowsFailure from "../workflows/Failure.ts"
import * as WorkspaceFailure from "./Failure.ts"
import { infrastructure } from "./Infrastructure.ts"
import { installationStatus, requestInstallationChange } from "./Installation.ts"
import { installedProviders, rebuildSources, searchGrants } from "./InstalledSearch.ts"
import { backlinks } from "./Links.ts"
import { currentGrant, providers } from "./Providers.ts"
import { publicFiles } from "./PublicFiles.ts"
import { resultLinks } from "./ResultLinks.ts"
import { changeCapability, changeQuota, changeSchedule, workloads } from "./Workloads.ts"

const settingsFailure = Failure.declare(WorkspaceFailure.settings)
const searchFailure = Failure.declare(WorkspaceFailure.search)

// Checks access and reads flag revisions in the session transaction. Returns the flag lookups, which may use a remote
// cache, to run after it commits.
const policy = Effect.fnUntraced(function*(device: string, app: string) {
  const tx = yield* CurrentTransaction
  const actor = yield* CurrentActor
  const { apps, now } = yield* RequestContext

  if (!actor) return yield* new Unauthorized()

  const flags = yield* evaluateFlags(app === "system" ? apps : [app], device, [
    "search.enabled",
    "search.semantic"
  ])

  let grantRevision = "owner"
  if (actor.kind === "guest") {
    const [grant] = yield* tx.select({ id: invitations.id }).from(invitations).where(
      currentGrant(app, actor.id, now)
    ).orderBy(desc(invitations.expires), invitations.id).limit(1)
    if (!grant) return yield* new Forbidden()
    grantRevision = grant.id
  }

  const installed = app === "system" && actor.kind === "owner" ? yield* searchGrants() : []
  const viewer = {
    audience: actor.kind,
    owner: actor.id,
    environment: actor.kind === "guest" ? "demo" : "private",
    grantRevision
  }

  return Effect.map(flags, (keys) => {
    const enabled = [...keys].filter(([, on]) => on.has("search.enabled")).map(([id]) => id)
    const semanticApps = enabled.filter((id) => keys.get(id)?.has("search.semantic"))

    return { enabled, installed, semanticApps, viewer }
  })
})

/**
 * Recheck the search flags and session before disclosing an authorized resource.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const searchPolicy = (apps: ReadonlyArray<string>, app: string) =>
  session(apps, app, (device) => policy(device, app)).pipe(Effect.flatten)

/**
 * The configured apps' hosts, which built-in search results open on.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface SearchHosts {
  readonly apps: ReadonlyArray<Pick<Application, "id" | "host">>
  readonly suffix: string
}

const find = (apps: ReadonlyArray<string>, app: string, hosts: SearchHosts) =>
  Effect.fnUntraced(function*({ payload, request }: {
    readonly payload: { readonly query: string; readonly limit?: number; readonly offset?: number }
    readonly request: HttpServerRequest.HttpServerRequest
  }) {
    const device = request.cookies[deviceCookie] ?? ""
    const current = transact(apps, policy(device, app)).pipe(Effect.flatten)

    const before = yield* current
    const installed = before.installed.length ? yield* installedProviders : []
    const sources = (yield* providers(before.enabled)).filter((provider) =>
      before.viewer.audience === "guest"
        ? provider.kind === "demo"
        : provider.kind !== "demo" && provider.kind !== "public-file"
    )
    const results = yield* search([...sources, ...installed], before.viewer, payload.query, {
      ...payload,
      semanticApps: [...before.semanticApps, ...installed.map((source) => source.app)]
    })

    // A grant or flag that changed during the search could disclose a record the caller no longer sees.
    const after = yield* current
    if (JSON.stringify(before) !== JSON.stringify(after)) return yield* new Conflict()

    const host = app !== "system" && request.headers.host.startsWith("api.") ? "api" : app

    return { ...results, items: resultLinks(results.items, host, hosts.apps, hosts.suffix) }
  }, searchFailure)

const settings = (apps: ReadonlyArray<string>, app: string) => {
  const onDevice = Effect.fnUntraced(
    function*<A, E, R>(work: (device: string) => Effect.Effect<A, E, R>) {
      const request = yield* HttpServerRequest.HttpServerRequest
      const saved = request.cookies[deviceCookie]
      const device = saved ?? opaqueToken()
      const result = yield* transact(apps, work(device))

      if (!saved) {
        yield* HttpEffect.appendPreResponseHandler((_, response) =>
          Effect.succeed(cookie(deviceCookie, device, "365 days")(response))
        )
      }

      return result
    }
  )
  const change = <A, E, R>(work: (device: string) => Effect.Effect<A, E, R>) => onDevice(work).pipe(settingsFailure)

  return {
    // The cached lookup runs after the session transaction commits.
    read: ({ params }: { readonly params: { readonly key: string } }) =>
      onDevice((device) => read(app, device, params.key)).pipe(Effect.flatten, settingsFailure),
    write: ({ params, payload }: {
      readonly params: { readonly key: string }
      readonly payload: Parameters<typeof write>[3]
    }) => change((device) => write(app, device, params.key, payload)),
    reset: ({ params, payload }: {
      readonly params: { readonly key: string }
      readonly payload: Parameters<typeof reset>[3]
    }) => change((device) => reset(app, device, params.key, payload))
  }
}

/**
 * Builds the settings and search routes of one application.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const workspace = (apps: ReadonlyArray<string>, app: string, hosts: SearchHosts) => {
  const group = workspaceGroup(app).prefix(`/${app}`)
  const layer = HttpApiBuilder.group(
    HttpApi.make("workspace").add(group),
    `workspace:${app}`,
    (handlers) => handlers.handleAll({ ...settings(apps, app), find: find(apps, app, hosts) })
  )

  return { group, layer }
}

/**
 * Builds the system settings routes.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const systemWorkspace = (apps: ReadonlyArray<string>) => {
  const group = systemSettings.prefix("/system")
  const layer = HttpApiBuilder.group(
    HttpApi.make("workspace").add(group),
    "workspace:system",
    (handlers) => handlers.handleAll(settings(apps, "system"))
  )

  return { group, layer }
}

/**
 * Builds the owner's search across applications.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const ownerSearch = (apps: ReadonlyArray<string>, hosts: SearchHosts) => {
  const group = workspaceSearch.prefix("/system")
  const layer = HttpApiBuilder.group(
    HttpApi.make("workspace").add(group),
    "workspaceSearch",
    (handlers) => handlers.handle("find", find(apps, "system", hosts))
  )

  return { group, layer }
}

/**
 * Builds the owner's backlinks for Home.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const ownerLinks = (apps: ReadonlyArray<string>) => {
  const layer = HttpApiBuilder.group(
    HttpApi.make("workspace").add(links),
    "links",
    (handlers) =>
      handlers.handle(
        "backlinks",
        Effect.fnUntraced(function*({ query }) {
          const target = parse(query.ref)
          if (Option.isNone(target)) return yield* new Invalid({ field: "ref" })

          return yield* transact(apps, backlinks(target.value, query))
        }, searchFailure)
      )
  )

  return { group: links, layer }
}

/**
 * Builds owner-only cache and index maintenance operations.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const operations = (apps: ReadonlyArray<string>) => {
  const owner = <A, E, R>(work: Effect.Effect<A, E, R>) => transact(apps, work)
  const declared = Failure.declare((error) =>
    WorkspaceFailure.settings(error) ?? WorkspaceFailure.search(error) ?? WorkflowsFailure.job(error)
  )
  // Adding a model probes the embedding role, so it can also fail the way an embedding call does.
  const probed = Failure.declare((error) => WorkspaceFailure.search(error) ?? WorkspaceFailure.embedding(error))

  const layer = HttpApiBuilder.group(
    HttpApi.make("workspace").add(workspaceMaintenance),
    "workspaceMaintenance",
    (handlers) =>
      handlers.handleAll({
        installation: () => installationStatus.pipe(declared),
        requestChange: Effect.fnUntraced(
          function*({ payload }) {
            const { fresh } = yield* SessionActor

            // Check and cancel never move the running release, so a stolen session gains nothing from them.
            if (!fresh && payload.action !== "check" && payload.action !== "cancel") {
              return yield* new FreshSignInRequired()
            }

            return yield* requestInstallationChange(payload)
          },
          declared
        ),
        infrastructure: () => infrastructure.pipe(declared),
        workloads: () => owner(workloads()).pipe(declared),
        capability: ({ payload }) => owner(changeCapability(payload)).pipe(declared),
        schedule: ({ payload }) => owner(changeSchedule(payload)).pipe(declared),
        quota: ({ payload }) => owner(changeQuota(payload)).pipe(declared),
        cache: () => Effect.flatMap(ReadCache, (cache) => cache.stats).pipe(declared),
        status: () => diagnostics().pipe(declared),
        rebuild: ({ payload }) =>
          rebuildSources(apps).pipe(
            Effect.flatMap((sources) => rebuild(sources, payload.batch, payload.steps, payload.restart)),
            declared
          ),
        models: () => coverage().pipe(declared),
        addModel: ({ payload }) => add(payload.privacy).pipe(probed),
        activateModel: ({ payload }) => activate(payload.key).pipe(declared),
        retryModel: ({ payload }) => retry(payload.key).pipe(declared),
        retention: () => owner(retentionStatus()).pipe(declared),
        changeRetention: ({ payload }) => owner(changeRetention(payload)).pipe(declared)
      })
  )

  return { group: workspaceMaintenance, layer }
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
    (handlers) =>
      handlers.handle(
        "published",
        Effect.fnUntraced(function*({ payload, request }) {
          const db = yield* Database
          // The lookup may use a remote cache, so it runs after the transaction commits.
          const allowed = db.transaction((tx) =>
            Effect.gen(function*() {
              const inRequest = yield* context(tx, request, apps)

              return yield* inRequest(publicSearchEnabled(apps))
            })
          ).pipe(Effect.flatten)

          const enabled = yield* allowed
          if (!enabled.length) return { items: [] }

          const result = yield* search(
            enabled.map(publicFiles),
            { owner: "public", audience: "public", environment: "public", grantRevision: "published" },
            payload.query,
            { ...payload, semantic: false }
          )

          // An application that turned public search off during the query discloses nothing.
          const current = yield* allowed
          if (result.items.some((item) => !current.includes(item.app))) return yield* new Conflict()

          return { ...result, items: result.items.map((item) => ({ ...item, link: "/#" + item.id })) }
        }, searchFailure)
      )
  )

  return { group: publicSearch, layer }
}
