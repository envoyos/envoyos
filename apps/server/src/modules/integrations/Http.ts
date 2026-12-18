/**
 * Typed integrations for the owner and app-specific browser sessions.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { forApplication, integrations } from "@envoyos/api/Integrations"
import { denied } from "@envoyos/identity/Contract"
import { appCookie } from "@envoyos/identity/Sessions"
import { deployment, type Principal, reject } from "@envoyos/integrations/Authority"
import * as Bindings from "@envoyos/integrations/Bindings"
import * as Catalogue from "@envoyos/integrations/Catalogue"
import * as Connections from "@envoyos/integrations/Connections"
import * as Executions from "@envoyos/integrations/Executions"
import * as Health from "@envoyos/integrations/Health"
import * as ApiAuthorization from "@envoyos/integrations/providers/ApiAuthorization"
import * as ApiClients from "@envoyos/integrations/providers/ApiClients"
import { clientDocument } from "@envoyos/integrations/providers/ApiDiscovery"
import * as OAuth from "@envoyos/integrations/providers/OAuth"
import { review } from "@envoyos/integrations/Review"
import { denySetup, requestSetup } from "@envoyos/integrations/Setup"
import * as Sync from "@envoyos/integrations/Sync"
import * as Packages from "@envoyos/integrations/ToolPackages"
import * as Flows from "@envoyos/workflows/ToolFlows"
import { Effect } from "effect"
import { HttpServerRequest, HttpServerResponse } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import { session } from "../identity/BrowserSession.ts"
import { availableApps } from "./Installed.ts"
import { failure, type GoogleOutcome, googleOutcome } from "./Outcomes.ts"

const principal = (apps: ReadonlyArray<string>, app: string) =>
  session(apps, app, (call) => Effect.gen(function*() {
    if (call.actor?.kind !== "owner") return yield* denied

    return {
      owner: call.actor.id,
      fresh: call.actor.fresh,
      apps: app === "system" ? yield* availableApps(call, apps) : [app],
      trace: call.traceId
    }
  }))

const authorize =
  (apps: ReadonlyArray<string>, app: string) => <A, E, R>(work: (principal: Principal) => Effect.Effect<A, E, R>) =>
    principal(apps, app).pipe(Effect.flatMap(work), Effect.catch(failure))

const first = <A>(rows: ReadonlyArray<A>) => rows.length ? Effect.succeed(rows[0]) : Effect.fail(reject("Missing"))

/**
 * OAuth always returns to the fixed API host. The cookie never leaves the server. The callback then sends the browser
 * to the Console accounts page with a fixed `google` result code instead of a JSON error.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const integrationRoutes = (config: ServerConfig) => {
  const apps = config.apps.map((app) => app.id)
  const owner = authorize(apps, "system")
  const api = "https://api." + config.domain + config.suffix
  const callback = (provider: string) => api + "/integrations/" + provider + "/callback"
  const accounts = config.branding.origins.console + "/accounts?google="

  const listAccounts = Effect.fnUntraced(function*(owner: string, id?: string) {
    const environment = yield* deployment
    const items = yield* Connections.list(owner, id)

    return items.map((item) => ({ ...item, environment }))
  })

  const layer = HttpApiBuilder.group(
    HttpApi.make("workspace").add(integrations),
    "integrations",
    (handlers) => handlers.handleAll({
      providers: () => owner(() => Effect.succeed(Catalogue.providers)),
      operations: ({ query }) =>
        owner((actor) =>
          Catalogue.imported(actor.owner).pipe(Effect.map((extra) => Catalogue.search(query.q, undefined, extra)))
        ),
      describe: ({ params }) =>
        owner((actor) =>
          Catalogue.imported(actor.owner).pipe(
            Effect.flatMap((extra) => Catalogue.describe(params.name, undefined, extra))
          )
        ),
      previewOperation: ({ params, payload }) => owner((actor) => Executions.preview(actor, params.app, payload)),
      resumeOperation: ({ params, payload }) =>
        owner((actor) => Executions.resume(actor, params.app, payload.binding, payload.receipt, "owner")),
      testOperation: ({ params, payload }) => owner((actor) => Executions.invoke(actor, params.app, payload, "owner")),

      discoverApi: ({ payload }) => owner((actor) => ApiClients.setup(actor, api, payload)),
      authorizeApi: ({ payload }) => owner((actor) => Effect.gen(function*() {
        const request = yield* HttpServerRequest.HttpServerRequest
        return yield* ApiAuthorization.start(actor, request.cookies[appCookie("system")], api, payload)
      })),
      apiClient: ({ params }) => Effect.succeed(clientDocument(callback("openapi/" + params.key))),
      apiCallback: Effect.fnUntraced(function*({ params, query }) {
        const request = yield* HttpServerRequest.HttpServerRequest
        const state = query.state
        const outcome = !state ? "expired" : yield* principal(apps, "system").pipe(
          Effect.flatMap((actor) =>
            Connections.finishImport(
              actor,
              request.cookies[appCookie("system")],
              callback("openapi/" + params.key),
              state,
              query.error ? undefined : query.code,
              query.iss
            )
          ),
          Effect.map((account) => "connected&imported=" + account.id),
          Effect.catch((error) => Effect.succeed(googleOutcome(error, query.error !== undefined)))
        )
        return HttpServerResponse.redirect(config.branding.origins.console + "/accounts?oauth=" + outcome).pipe(
          HttpServerResponse.setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" })
        )
      }),
      importOpenApi: ({ payload }) => owner((actor) => Connections.importOpenApi(actor, payload)),
      connections: () => owner((actor) => listAccounts(actor.owner)),
      connection: ({ params }) => owner((actor) => listAccounts(actor.owner, params.id).pipe(Effect.flatMap(first))),
      registrations: () => owner(() => OAuth.inventory(api)),
      oauth: ({ payload }) => owner((actor) => Effect.gen(function*() {
        const request = yield* HttpServerRequest.HttpServerRequest

        return yield* OAuth.start(
          actor,
          request.cookies[appCookie("system")],
          callback(payload.provider ?? "google"),
          payload
        )
      })),
      callback: Effect.fnUntraced(function*({ query, params }) {
        const request = yield* HttpServerRequest.HttpServerRequest

        const state = query.state
        const outcome = !state ? "expired" : yield* principal(apps, "system").pipe(
          Effect.flatMap((actor) =>
            Connections.connectOAuth(
              actor,
              request.cookies[appCookie("system")],
              callback(params.provider),
              state,
              query.error ? undefined : query.code,
              params.provider
            )
          ),
          Effect.as<GoogleOutcome>("connected"),
          Effect.catch((error) => Effect.succeed(googleOutcome(error, query.error !== undefined)))
        )

        return HttpServerResponse.redirect(
          (params.provider === "google" ? accounts : config.branding.origins.console + "/accounts?oauth=") + outcome
        ).pipe(
          HttpServerResponse.setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" })
        )
      }),
      workspace: () => owner(Connections.workspace),
      token: ({ payload }) => owner((actor) => Connections.connectToken(actor, payload)),
      posthog: ({ payload }) => owner((actor) => Connections.connectToken(actor, payload)),
      label: ({ params, payload }) => owner((actor) => Connections.label(actor, params.id, payload)),
      targets: ({ params, payload }) =>
        owner((actor) => Connections.discoverTargets(actor, params.id, payload.kind, payload.cursor)),
      test: ({ params }) => owner((actor) => Health.test(actor, params.id)),
      disconnect: ({ params }) => owner((actor) => Connections.disconnect(actor, params.id)),

      bindings: () => owner((actor) => Bindings.list(actor)),
      setupAccount: ({ payload }) => owner((actor) => requestSetup(actor, payload.app, payload.request)),
      denySetup: ({ params }) => owner((actor) => denySetup(actor, params.id)),
      assign: ({ payload }) => owner((actor) => Bindings.assign(actor, payload)),
      revoke: ({ params, payload }) =>
        owner((actor) => Bindings.revoke(actor, params.id, payload.revision, payload.operation)),

      toolPackages: () => owner(Packages.list),
      proposeTools: ({ payload }) => owner((actor) => Packages.propose(actor, payload)),
      publishTools: ({ payload }) => owner((actor) => Packages.publish(actor, payload)),
      flows: () => owner(Flows.list),
      flowInput: ({ params }) => owner((actor) => Flows.inspect(actor, params.id)),
      saveFlow: ({ payload }) => owner((actor) => Flows.save(actor, payload)),
      controlFlow: ({ payload }) => owner((actor) => Flows.control(actor, payload)),
      history: () => owner((actor) => Executions.history(actor.owner)),
      execution: ({ params }) =>
        owner((actor) => Executions.history(actor.owner, params.id).pipe(Effect.flatMap(first))),
      review: ({ params }) => owner((actor) => review(actor, params.id)),
      decide: ({ params, payload }) => owner((actor) => Executions.decide(actor, params.id, payload)),

      syncs: () => owner((actor) => Sync.list(actor.owner)),
      schedule: ({ params, payload }) => owner((actor) => Sync.create(actor, params.app, payload)),
      change: ({ params, payload }) => owner((actor) => Sync.change(actor, params.id, payload.action))
    })
  )

  return { group: integrations, layer }
}

/**
 * Resolves the app from the route. Submitted JSON cannot choose another app or environment.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const applicationIntegrations = (apps: ReadonlyArray<string>, app: string) => {
  const authorized = authorize(apps, app)
  const id = "integrations:" + app
  const group = forApplication(id).prefix(`/${app}`)

  const allowed = Effect.fnUntraced(function*(principal: Principal, binding: string) {
    const rows = yield* Bindings.list(principal, app)
    const selected = rows.find((row) => row.id === binding)

    if (!selected) return yield* reject("Missing")

    return new Set(selected.operations)
  })

  const layer = HttpApiBuilder.group(HttpApi.make("workspace").add(group), id, (handlers) => handlers.handleAll({
    bindings: () => authorized((actor) => Bindings.list(actor, app)),
    operations: ({ params, query }) =>
      authorized((actor) =>
        allowed(actor, params.id).pipe(
          Effect.flatMap((names) =>
            Catalogue.imported(actor.owner).pipe(Effect.map((extra) => Catalogue.search(query.q, names, extra)))
          )
        )
      ),
    describe: ({ params }) =>
      authorized((actor) =>
        allowed(actor, params.id).pipe(
          Effect.flatMap((names) =>
            Catalogue.imported(actor.owner).pipe(
              Effect.flatMap((extra) => Catalogue.describe(params.name, names, extra))
            )
          )
        )
      ),
    execute: ({ payload }) => authorized((actor) => Executions.invoke(actor, app, payload)),
    snapshot: ({ params }) => authorized((actor) => Sync.snapshot(actor, app, params.id))
  }))

  return { group, layer }
}
