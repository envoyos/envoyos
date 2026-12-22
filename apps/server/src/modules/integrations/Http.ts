/**
 * Typed integrations for the owner and app-specific browser sessions.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { integrationCallbacks } from "@envoyos/api/IntegrationCallbacks"
import { forApplication, integrations } from "@envoyos/api/Integrations"
import { currentTraceId } from "@envoyos/database/TraceContext"
import { deployment, type Principal } from "@envoyos/integrations/Authority"
import * as Bindings from "@envoyos/integrations/Bindings"
import * as Catalogue from "@envoyos/integrations/Catalogue"
import { disconnect } from "@envoyos/integrations/connections/Disconnect"
import { discoverTargets } from "@envoyos/integrations/connections/Discovery"
import { label, list } from "@envoyos/integrations/connections/Metadata"
import { connectOAuth } from "@envoyos/integrations/connections/OAuth"
import { finishImport, importOpenApi } from "@envoyos/integrations/connections/OpenApi"
import { connectToken, workspace } from "@envoyos/integrations/connections/Token"
import { decide, resume } from "@envoyos/integrations/executions/Approvals"
import { history } from "@envoyos/integrations/executions/History"
import { invoke, preview } from "@envoyos/integrations/executions/Invoke"
import * as Health from "@envoyos/integrations/Health"
import * as ApiAuthorization from "@envoyos/integrations/providers/ApiAuthorization"
import * as ApiClients from "@envoyos/integrations/providers/ApiClients"
import { clientDocument } from "@envoyos/integrations/providers/ApiDiscovery"
import * as OAuth from "@envoyos/integrations/providers/OAuth"
import { review } from "@envoyos/integrations/Review"
import { denySetup, requestSetup } from "@envoyos/integrations/Setup"
import * as Sync from "@envoyos/integrations/Sync"
import * as Packages from "@envoyos/integrations/ToolPackages"
import { Missing } from "@envoyos/sdk/Errors"
import type { OwnerId } from "@envoyos/sdk/Identifiers"
import * as Flows from "@envoyos/workflows/ToolFlows"
import { Array, Effect, Option } from "effect"
import { HttpServerResponse } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import * as Failure from "../../platform/http/Failure.ts"
import * as WorkflowsFailure from "../workflows/Failure.ts"
import * as IntegrationsFailure from "./Failure.ts"
import { type CallbackOutcome, callbackOutcome } from "./Outcomes.ts"
import { ownerPrincipal, scopedPrincipal } from "./Principal.ts"

const failed = Failure.declare((error) => IntegrationsFailure.integration(error) ?? WorkflowsFailure.job(error))

const first = <A>(rows: ReadonlyArray<A>) =>
  Option.match(Array.head(rows), { onNone: () => Effect.fail(new Missing()), onSome: Effect.succeed })

// The callbacks redirect for every outcome, so the browser never sees a JSON error.
const redirect = (location: string) =>
  HttpServerResponse.redirect(location).pipe(
    HttpServerResponse.setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" })
  )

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
  const owner = <A, E, R>(work: (actor: Principal) => Effect.Effect<A, E, R>) =>
    ownerPrincipal(apps).pipe(Effect.flatMap(work), failed)
  const api = "https://api." + config.domain + config.suffix
  const callback = (provider: string) => api + "/integrations/" + provider + "/callback"
  const accounts = config.branding.origins.console + "/accounts?google="

  const listAccounts = Effect.fnUntraced(function*(owner: OwnerId, id?: string) {
    const environment = yield* deployment
    const items = yield* list(owner, id)

    return items.map((item) => ({ ...item, environment }))
  })

  // Callbacks carry no session. The stored OAuth state names the owner, so they need only the trace.
  const callbackScope = Effect.map(currentTraceId, (trace) => ({ apps, trace }))

  const callbacks = HttpApiBuilder.group(
    HttpApi.make("workspace").add(integrationCallbacks),
    "integrationCallbacks",
    (handlers) => handlers.handleAll({
      apiClient: ({ params }) => Effect.succeed(clientDocument(callback("openapi/" + params.key))),
      apiCallback: Effect.fnUntraced(function*({ params, query }) {
        const state = query.state
        const scope = yield* callbackScope
        const outcome = !state ? "expired" : yield* finishImport(
          scope,
          callback("openapi/" + params.key),
          state,
          query.error ? undefined : query.code,
          query.iss
        ).pipe(
          Effect.map((account) => "connected&imported=" + account.id),
          Effect.catch((error) => Effect.succeed(callbackOutcome(error, query.error !== undefined)))
        )

        return redirect(config.branding.origins.console + "/accounts?oauth=" + outcome)
      }),
      callback: Effect.fnUntraced(function*({ query, params }) {
        const state = query.state
        const scope = yield* callbackScope
        const outcome = !state ? "expired" : yield* connectOAuth(
          scope,
          callback(params.provider),
          state,
          query.error ? undefined : query.code,
          params.provider
        ).pipe(
          Effect.as<CallbackOutcome>("connected"),
          Effect.catch((error) => Effect.succeed(callbackOutcome(error, query.error !== undefined)))
        )

        return redirect(
          (params.provider === "google" ? accounts : config.branding.origins.console + "/accounts?oauth=") + outcome
        )
      })
    })
  )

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
      previewOperation: ({ params, payload }) => owner((actor) => preview(actor, params.app, payload)),
      resumeOperation: ({ params, payload }) =>
        owner((actor) => resume(actor, params.app, payload.binding, payload.receipt, "owner")),
      testOperation: ({ params, payload }) => owner((actor) => invoke(actor, params.app, payload, "owner")),

      discoverApi: ({ payload }) => owner((actor) => ApiClients.setup(actor, api, payload)),
      authorizeApi: ({ payload }) => owner((actor) => ApiAuthorization.start(actor, api, payload)),
      importOpenApi: ({ payload }) => owner((actor) => importOpenApi(actor, payload)),
      connections: () => owner((actor) => listAccounts(actor.owner)),
      connection: ({ params }) => owner((actor) => listAccounts(actor.owner, params.id).pipe(Effect.flatMap(first))),
      registrations: () => owner(() => OAuth.inventory(api)),
      oauth: ({ payload }) => owner((actor) => OAuth.start(actor, callback(payload.provider ?? "google"), payload)),
      workspace: () => owner(workspace),
      token: ({ payload }) => owner((actor) => connectToken(actor, payload)),
      posthog: ({ payload }) => owner((actor) => connectToken(actor, payload)),
      label: ({ params, payload }) => owner((actor) => label(actor, params.id, payload)),
      targets: ({ params, payload }) =>
        owner((actor) => discoverTargets(actor, params.id, payload.kind, payload.cursor)),
      test: ({ params }) => owner((actor) => Health.test(actor, params.id)),
      disconnect: ({ params }) => owner((actor) => disconnect(actor, params.id)),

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
      history: () => owner((actor) => history(actor.owner)),
      execution: ({ params }) => owner((actor) => history(actor.owner, params.id).pipe(Effect.flatMap(first))),
      review: ({ params }) => owner((actor) => review(actor, params.id)),
      decide: ({ params, payload }) => owner((actor) => decide(actor, params.id, payload)),

      syncs: () => owner((actor) => Sync.list(actor.owner)),
      schedule: ({ params, payload }) => owner((actor) => Sync.create(actor, params.app, payload)),
      change: ({ params, payload }) => owner((actor) => Sync.change(actor, params.id, payload.action))
    })
  )

  return [{ group: integrations, layer }, { group: integrationCallbacks, layer: callbacks }] as const
}

/**
 * Resolves the app from the route. Submitted JSON cannot choose another app or environment.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const applicationIntegrations = (app: string) => {
  const authorized = <A, E, R>(work: (actor: Principal) => Effect.Effect<A, E, R>) =>
    scopedPrincipal([app]).pipe(Effect.flatMap(work), failed)
  const group = forApplication(app)

  const allowed = Effect.fnUntraced(function*(principal: Principal, binding: string) {
    const rows = yield* Bindings.list(principal, app)
    const selected = rows.find((row) => row.id === binding)

    if (!selected) return yield* new Missing()

    return new Set(selected.operations)
  })

  const layer = HttpApiBuilder.group(
    HttpApi.make("workspace").add(group),
    group.identifier,
    (handlers) => handlers.handleAll({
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
      execute: ({ payload }) => authorized((actor) => invoke(actor, app, payload)),
      snapshot: ({ params }) => authorized((actor) => Sync.snapshot(actor, app, params.id))
    })
  )

  return { group, layer }
}
