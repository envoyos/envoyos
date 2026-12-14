/**
 * Embedded entry schema, PostgreSQL routes and tests for the standalone CLI.
 * @stability unstable
 * @since 0.0.1
 */

/** @internal */
export const serverFiles = {
  "server/Entries.ts": `import { Clock, Effect, Layer } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { SqlClient } from "effect/sql"

import { Api, type Entry, EntryMissing, StorageUnavailable } from "../shared/Api.ts"

export const entries = HttpApiBuilder.group(Api, "entries", Effect.fn(function*(group) {
  const sql = yield* SqlClient.SqlClient
  const unavailable = () => new StorageUnavailable()

  return group.handleAll({
    list: () => sql<typeof Entry.Type>\`
      SELECT id, title, content, updated_at::float8 AS "updatedAt"
      FROM entries ORDER BY updated_at DESC, id
    \`.pipe(Effect.mapError(unavailable)),

    create: Effect.fn("Entries.create")(function*({ payload }) {
      const now = yield* Clock.currentTimeMillis
      const [entry] = yield* sql<typeof Entry.Type>\`
        INSERT INTO entries (title, content, updated_at)
        VALUES (\${payload.title}, \${payload.content}, \${now})
        RETURNING id, title, content, updated_at::float8 AS "updatedAt"
      \`.pipe(Effect.mapError(unavailable))

      return entry
    }),

    update: Effect.fn("Entries.update")(function*({ params, payload }) {
      const now = yield* Clock.currentTimeMillis
      const [entry] = yield* sql<typeof Entry.Type>\`
        UPDATE entries SET title = \${payload.title}, content = \${payload.content}, updated_at = \${now}
        WHERE id = \${params.id}
        RETURNING id, title, content, updated_at::float8 AS "updatedAt"
      \`.pipe(Effect.mapError(unavailable))

      if (!entry) return yield* new EntryMissing(params)

      return entry
    }),

    remove: Effect.fn("Entries.remove")(function*({ params }) {
      const [entry] = yield* sql<{ id: string }>\`
        DELETE FROM entries WHERE id = \${params.id} RETURNING id
      \`.pipe(Effect.mapError(unavailable))

      if (!entry) return yield* new EntryMissing(params)

      return entry
    })
  })
}))

export const routes = HttpApiBuilder.layer(Api, { openapiPath: "/openapi.json" }).pipe(Layer.provide(entries))
`,
  "server/Main.ts": `import { NodeRuntime } from "@effect/platform-node"
import { database } from "@envoyos/runtime/Database"
import { installed } from "@envoyos/runtime/Installed"
import { health, server, web } from "@envoyos/runtime/Server"
import { Config, Effect, Layer, Option } from "effect"
import { FetchHttpClient, HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"

import { application } from "../app.ts"
import { routes } from "./Entries.ts"
import { migrations } from "./Migrations.ts"

// A browser outside this origin must not be able to write to the local database.
const localOnly = HttpRouter.middleware((route) => Effect.gen(function*() {
  const { headers } = yield* HttpServerRequest.HttpServerRequest
  const { host, origin } = headers

  if (!host || !/^(127\\.0\\.0\\.1|localhost|\\[::1\\])(:\\d+)?$/.test(host) || (origin && origin !== "http://" + host)) {
    return HttpServerResponse.empty({ status: 403 })
  }

  return yield* route
}), { global: true })

const program = Effect.gen(function*() {
  const settings = yield* Effect.forEach(
    ["ENVOYOS_ISSUER", "ENVOYOS_ORIGIN", "ENVOYOS_INSTALLATION", "ENVOYOS_CREDENTIAL"],
    (key) => Config.option(Config.Redacted(key))
  )
  if (settings.some(Option.isSome)) {
    const auth = yield* installed(application, { allowGuests: true }).pipe(Effect.provide(FetchHttpClient.layer))
    const access = auth.protectWith((request, actor) => {
      const read = request.method === "GET" || request.method === "HEAD"
      if (!read && actor.kind === "guest") return
      return {
        operation: read ? "entries.read" : "entries.write",
        resource: request.url.split("?")[0]
      }
    })
    yield* migrations
    const browser = application.surfaces.some((surface: string) => surface === "web")
    const app = Layer.mergeAll(
      health(application),
      auth.routes,
      routes.pipe(Layer.provide(access)),
      browser ? web(application) : Layer.empty
    )
    return yield* HttpRouter.serve(app, { disableLogger: true }).pipe(Layer.provide(server), Layer.launch)
  }

  yield* Config.Literals(["127.0.0.1", "localhost", "::1"], "HOST").pipe(Config.withDefault("127.0.0.1"))
  yield* migrations

  return yield* HttpRouter.serve(Layer.mergeAll(routes, health(application), localOnly)).pipe(
    Layer.provide(server),
    Layer.launch
  )
})

program.pipe(Effect.provide(database), NodeRuntime.runMain)
`,
  "server/Migrate.ts": `import { NodeRuntime } from "@effect/platform-node"
import { database } from "@envoyos/runtime/Database"
import { Effect } from "effect"

import { migrations } from "./Migrations.ts"

migrations.pipe(Effect.provide(database), NodeRuntime.runMain)
`,
  "server/Migrations.ts": `import { migrate } from "@envoyos/runtime/Database"

import { application } from "../app.ts"

export const migrations = migrate(application.id, [
  {
    version: 1,
    sql: \`CREATE TABLE entries (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      title text NOT NULL,
      content text NOT NULL,
      updated_at bigint NOT NULL
    )\`
  }
])
`,
  "shared/Api.ts": `import { Schema } from "effect"
import { HttpApi, HttpApiEndpoint, HttpApiGroup } from "effect/http-api"

import { application } from "../app.ts"

export const Draft = Schema.Struct({
  title: Schema.String.check(Schema.isPattern(/\\S/), Schema.isMaxLength(200)),
  content: Schema.String.check(Schema.isMaxLength(100_000))
})

const params = { id: Schema.String.check(Schema.isUUID()) }

export const Entry = Schema.Struct({
  ...params,
  ...Draft.fields,
  updatedAt: Schema.Int
})

export class EntryMissing extends Schema.TaggedError<EntryMissing>()("EntryMissing", params) {}

export class StorageUnavailable extends Schema.TaggedError<StorageUnavailable>()("StorageUnavailable", {}) {}

const unavailable = StorageUnavailable.annotate({ httpApiStatus: 503 })
const errors = [EntryMissing.annotate({ httpApiStatus: 404 }), unavailable]

export const Api = HttpApi.make(application.id).add(
  HttpApiGroup.make("entries").add(
    HttpApiEndpoint.get("list", "/entries", { success: Schema.Array(Entry), error: unavailable }),
    HttpApiEndpoint.post("create", "/entries", { payload: Draft, success: Entry, error: unavailable }),
    HttpApiEndpoint.put("update", "/entries/:id", { params, payload: Draft, success: Entry, error: errors }),
    HttpApiEndpoint.delete("remove", "/entries/:id", { params, success: Schema.Struct(params), error: errors })
  ).prefix("/api")
)

export type Draft = typeof Draft.Type
export type Entry = typeof Entry.Type
`,
  "test/Api.test.ts": `import { assert, it } from "@effect/vitest"
import { grantUntil } from "@envoyos/testing/Access"
import { authorize } from "@envoyos/runtime/Access"
import { Clock, Effect, Schema } from "effect"

import { application } from "../app.ts"
import { Draft } from "../shared/Api.ts"

it("accepts an empty body but requires a visible title", () => {
  assert.isTrue(Schema.is(Draft)({ title: "Today", content: "" }))
  assert.isFalse(Schema.is(Draft)({ title: "  ", content: "Private notes" }))
})

it.effect("a read grant for one entry cannot open another", () => Effect.gen(function*() {
  const operation = {
    app: application.id,
    installation: "local",
    actor: "writer",
    capability: "entries.read",
    resource: "first"
  }
  const grant = grantUntil(operation, (yield* Clock.currentTimeMillis) + 1_000)

  yield* authorize(operation, [grant])

  const denied = yield* Effect.flip(authorize({ ...operation, resource: "second" }, [grant]))

  assert.strictEqual(denied._tag, "AccessDenied")
}))
`
}
