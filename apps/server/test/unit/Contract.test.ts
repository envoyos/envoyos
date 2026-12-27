/**
 * Tests that every API endpoint is typed, authenticated, documented and declares SDK errors.
 */
import { assert, it } from "@effect/vitest"
import * as Security from "@envoyos/api/Security"
import * as Errors from "@envoyos/sdk/Errors"
import { ConfigProvider, Context, Effect, Option, Schema, SchemaAST } from "effect"
import { HttpApi, HttpApiEndpoint, type HttpApiMiddleware, OpenApi } from "effect/http-api"

import { serverConfig } from "../../src/config/ServerConfig.ts"
import { apiContract } from "../../src/roles/Api.ts"
import { domain } from "../fixtures/Applications.ts"

const contract = Effect.gen(function*() {
  const config = yield* serverConfig.pipe(
    Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({ DOMAIN: domain, FIXTURES: "true" })))
  )

  return { api: apiContract(config), apps: config.apps.map(({ id }) => id) }
})

type Part = "params" | "query" | "headers" | "payload" | "success"

const open = (ast: SchemaAST.AST) =>
  ast._tag === "Unknown" || ast._tag === "Any" ||
  (ast._tag === "Declaration" &&
    ["effect/schema/Json", "effect/schema/MutableJson"].includes(
      String((ast.annotations?.representation as { id?: unknown } | undefined)?.id)
    ))

// Walks the type and encoded sides. `described` resets at each property, so a description on an enclosing struct
// does not excuse an open field. Shared nodes such as `Schema.Json` recur, so only a recursive `Suspend` stops the walk.
const openSites = (root: SchemaAST.AST) => {
  const found: Array<{ readonly path: string; readonly described: boolean }> = []
  const entered = new Set<SchemaAST.AST>()

  const walk = (ast: SchemaAST.AST, path: string, described: boolean): void => {
    const here = described || SchemaAST.resolveDescription(ast) !== undefined
    if (open(ast)) found.push({ path, described: here })

    for (const link of ast.encoding ?? []) walk(link.to, path, here)

    switch (ast._tag) {
      case "Declaration":
        return ast.typeParameters.forEach((parameter) => walk(parameter, path, here))
      case "Arrays":
        return [...ast.elements, ...ast.rest].forEach((element) => walk(element, path + "[]", here))
      case "Objects":
        ast.propertySignatures.forEach((property) => walk(property.type, path + "." + String(property.name), false))
        return ast.indexSignatures.forEach((index) => walk(index.type, path + ".*", here))
      case "Union":
        return ast.types.forEach((member) => walk(member, path, here))
      case "Suspend": {
        if (entered.has(ast)) return
        entered.add(ast)
        walk(ast.thunk(), path, here)
        entered.delete(ast)
      }
    }
  }

  walk(root, "", false)
  return found
}

const parts = (endpoint: HttpApiEndpoint.Top): ReadonlyArray<readonly [Part, Schema.Top]> => [
  ...(endpoint.params ? [["params", endpoint.params] as const] : []),
  ...(endpoint.query ? [["query", endpoint.query] as const] : []),
  ...(endpoint.headers ? [["headers", endpoint.headers] as const] : []),
  ...[...endpoint.payload.values()].flatMap(({ schemas }) => schemas.map((schema) => ["payload", schema] as const)),
  ...[...endpoint.success].map((schema) => ["success", schema] as const)
]

// The values the contract leaves open, by why, keyed by group, endpoint and path. A per-app group is written with
// `<app>`. Every site must also carry a description saying why, so /openapi.json explains it.
const allowed = new Set(
  Object.values({
    "JSON Schema documents": [
      "ai:<app>.generate payload.schema.*",
      "ai:<app>.generate payload.tools[].input.*",
      "ai:<app>.grounded payload.input.schema.*",
      "ai:<app>.grounded payload.input.tools[].input.*",
      "ai:<app>.prompt payload.input.schema.*",
      "ai:<app>.prompt payload.input.tools[].input.*",
      "ai:<app>.stream payload.schema.*",
      "ai:<app>.stream payload.tools[].input.*",
      "ai:<app>.structured payload.schema.*",
      "ai:<app>.structured payload.tools[].input.*",
      "events.rules success.apps[].operations[].input.*",
      "events.rules success.apps[].operations[].output.*",
      "integrations.describe success.input.*",
      "integrations.describe success.output.*",
      "integrations:<app>.describe success.input.*",
      "integrations:<app>.describe success.output.*",
      "intelligence.evaluate payload.cases[].input.schema.*",
      "intelligence.evaluate payload.cases[].input.tools[].input.*",
      "intelligence.prompts success[].input.*",
      "intelligence.prompts success[].output.*",
      "intelligence.publish payload.input.*",
      "intelligence.publish payload.output.*",
      "intelligence.publish success.input.*",
      "intelligence.publish success.output.*",
      "intelligence.skills success[].input.*",
      "intelligence.skills success[].output.*"
    ],
    "OpenAPI documents, checked by the importer": [
      "integrations.authorizeApi payload.source.document.*",
      "integrations.importOpenApi payload.document.*"
    ],
    "Model output and the tool arguments a model proposes": [
      "ai:<app>.generate success.object",
      "ai:<app>.generate success.tools[].input.*",
      "ai:<app>.grounded success.result.object",
      "ai:<app>.grounded success.result.tools[].input.*",
      "ai:<app>.prompt success.object",
      "ai:<app>.prompt success.tools[].input.*",
      "ai:<app>.structured success.object",
      "ai:<app>.structured success.tools[].input.*"
    ],
    "Prompt parameters, checked against the owner-written JSON Schema": ["ai:<app>.prompt payload.parameters.*"],
    "Operation input, checked against the operation's input schema": [
      "events.rules success.apps[].connections[].input.*",
      "integrations.flowInput success.request.input.*",
      "integrations.previewOperation payload.input.*",
      "integrations.review success.request.input.*",
      "integrations.schedule payload.input.*",
      "integrations.testOperation payload.input.*",
      "integrations:<app>.execute payload.input.*"
    ],
    "Provider data an operation or sync returns": [
      "integrations.resumeOperation success.data",
      "integrations.testOperation success.data",
      "integrations:<app>.execute success.data",
      "integrations:<app>.snapshot success[]"
    ],
    "Run output, defined by the app's job": [
      "execution.approve success.output",
      "execution.cancel success.output",
      "execution.inspect success.output",
      "execution.reject success.output",
      "execution.retry success.output",
      "execution.runs success.items[].output",
      "execution.signal success.output",
      "runs:<app>.inspect success.output",
      "runs:<app>.list success[].output",
      "submission:<app>.submit success.output",
      "submission:system.submit success.output"
    ],
    "Job input, checked against the job's input schema": [
      "schedules.create payload.input",
      "schedules.create success.input",
      "schedules.list success[].input",
      "schedules.pause success.input",
      "schedules.remove success.input",
      "schedules.resume success.input",
      "schedules.update payload.input",
      "schedules.update success.input",
      "submission:<app>.submit payload.input",
      "submission:system.submit payload.input"
    ],
    "Setting values, checked per key by the setting's definition": [
      "workspace:<app>.read success.value",
      "workspace:<app>.reset success.value",
      "workspace:<app>.write payload.value",
      "workspace:<app>.write success.value",
      "workspace:system.read success.value",
      "workspace:system.reset success.value",
      "workspace:system.write payload.value",
      "workspace:system.write success.value"
    ],
    "Display values each application defines": ["dashboardBootstrap.bootstrap success.display.values.*"],
    "WebAuthn options and credentials, checked by the WebAuthn verifier": [
      "identityCeremony.begin success.options",
      "identityCeremony.finish payload.credential",
      "identityConfirm.confirm payload.credential",
      "identityConfirm.confirm-begin success.options",
      "systemConfirm.confirm payload.credential",
      "systemConfirm.confirm-begin success.options"
    ],
    "Webhook event fields the sender defines, decoded after the signature check": [
      "webhookRelay.receive payload.data.*"
    ]
  }).flat()
)

const authentication: ReadonlyArray<Context.Key<unknown, unknown>> = [
  Security.OwnerSession,
  Security.MemberSession,
  Security.ShareGrant,
  Security.WorkerBearer,
  Security.DeviceBearer,
  Security.SignedRelay,
  Security.Public
]

const errorClasses: ReadonlyArray<Schema.Top> = Object.values(Errors).filter(Schema.isSchema)

// Endpoints keep each error in its response form, memoized per class, so a probe endpoint yields the same values.
const errorResponses = new Set<unknown>(HttpApiEndpoint.get("probe", "/probe", { error: errorClasses }).error)

it.effect("declares every endpoint typed, authenticated, documented and with sdk errors", () =>
  Effect.gen(function*() {
    const { api, apps } = yield* contract
    const app = new RegExp("(^|:)(" + apps.join("|") + ")$")
    const problems: Array<string> = []
    const found = new Set<string>()

    HttpApi.reflect(api, {
      onGroup: () => {},
      onEndpoint: ({ endpoint, group }) => {
        const name = group.identifier.replace(app, "$1<app>") + "." + endpoint.identifier

        for (const [part, schema] of parts(endpoint)) {
          for (const site of openSites(schema.ast)) {
            const key = name + " " + part + site.path
            found.add(key)
            if (!allowed.has(key)) problems.push("open value at " + key)
            else if (!site.described) problems.push("undescribed open value at " + key)
          }
        }

        const middlewares = [...endpoint.middlewares]
        const authenticated = middlewares.filter((middleware) => authentication.includes(middleware))
        if (authenticated.length !== 1) {
          problems.push(name + " has " + authenticated.length + " authentication middlewares")
        }

        const foreign = [...endpoint.error].filter((schema) => !errorResponses.has(schema)).concat(
          middlewares.flatMap((middleware) => [...(middleware as HttpApiMiddleware.AnyService).error]).filter(
            (schema) => !errorClasses.includes(schema)
          )
        )
        if (foreign.length > 0) problems.push(name + " declares an error outside @envoyos/sdk/Errors")

        if (Context.getOption(endpoint.annotations, OpenApi.Summary)._tag === "None") {
          problems.push(name + " has no summary")
        }
      }
    })

    assert.deepStrictEqual([...new Set(problems)], [])
    // An entry for a removed or tightened endpoint would keep its permission to reopen, and a detector that stops
    // matching would find nothing and pass.
    assert.deepStrictEqual([...allowed].filter((key) => !found.has(key)), [])
  }))

// Two routes for one operation drift apart in their checks, limits and CORS entries. Per-app groups repeat by design.
it.effect("serves each operation on one route", () =>
  Effect.gen(function*() {
    const { api, apps } = yield* contract
    const perApp = new RegExp("(^|:)(" + apps.join("|") + ")$")
    const routes = new Map<string, Array<string>>()

    HttpApi.reflect(api, {
      onGroup: () => {},
      onEndpoint: ({ endpoint, group }) => {
        if (perApp.test(group.identifier)) return

        const summary = Context.getOption(endpoint.annotations, OpenApi.Summary).pipe(Option.getOrElse(() => ""))
        routes.set(summary, [...(routes.get(summary) ?? []), endpoint.method + " " + endpoint.path])
      }
    })

    assert.deepStrictEqual([...routes].filter(([, paths]) => paths.length > 1), [])
  }))
