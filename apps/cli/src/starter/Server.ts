/**
 * Journal API and schema for the standalone CLI.
 * @stability unstable
 * @since 0.0.1
 */

/** @internal */
export const serverFiles = {
  "server/Main.ts": `import { NodeRuntime } from "@effect/platform-node"
import { database } from "@envoyos/runtime/Database"
import { installed } from "@envoyos/runtime/Installed"
import { health, server, web } from "@envoyos/runtime/Server"
import { Config, Effect, Layer, Option } from "effect"
import { FetchHttpClient, HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"

import { application } from "../app.ts"
import { routes } from "./Entries.ts"
import { worker } from "./Automation.ts"
import { migrations, verifySchema } from "./Migrations.ts"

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
      if (actor.kind === "guest" && (!read || request.url.split("?")[0] !== "/api/entries")) return
      return {
        operation: read ? "entries.read" : "entries.write",
        resource: request.url.split("?")[0]
      }
    })
    yield* verifySchema
    yield* Effect.forkChild(worker.pipe(Effect.provide(FetchHttpClient.layer)))
    const browser = application.surfaces.some((surface: string) => surface === "web")
    const app = Layer.mergeAll(
      health(application, verifySchema),
      auth.routes,
      routes.pipe(Layer.provide(access)),
      browser ? web(application) : Layer.empty
    )
    return yield* HttpRouter.serve(app, { disableLogger: true }).pipe(Layer.provide(server), Layer.launch)
  }

  yield* Config.Literals(["127.0.0.1", "localhost", "::1"], "HOST").pipe(Config.withDefault("127.0.0.1"))
  yield* migrations

  return yield* HttpRouter.serve(Layer.mergeAll(routes, health(application, verifySchema, {local:true}), localOnly)).pipe(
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
  "server/Migrations.ts": `import { migrate, verify } from "@envoyos/runtime/Database"
import { migration as receipts } from "@envoyos/runtime/Outbox"
import { migration } from "@envoyos/runtime/Sync"

import { application } from "../app.ts"

const steps = [
  { version: 1, sql: migration },
  {
    version: 2,
    sql: \`
    DO $$ BEGIN
    CREATE TABLE journal_identity (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      server_device uuid NOT NULL DEFAULT gen_random_uuid()
    );
    INSERT INTO journal_identity DEFAULT VALUES;
    CREATE TABLE attachments (
      id uuid PRIMARY KEY,
      retry_key uuid NOT NULL UNIQUE,
      metadata jsonb NOT NULL,
      local_bytes bytea
    );
    CREATE TABLE attachment_links (
      id uuid PRIMARY KEY,
      attachment uuid NOT NULL REFERENCES attachments,
      expires_at bigint NOT NULL
    );
    CREATE VIEW entries WITH (security_invoker = true) AS
      SELECT id, revision::float8 AS revision, value->>'title' AS title, value->>'content' AS content,
             (value->>'updatedAt')::float8 AS "updatedAt", value->'attachment' AS attachment
      FROM sync_heads WHERE stream='entry' AND value <> 'null'::jsonb;
    END $$
  \`
  },
  {
    version: 3,
    sql: \`
    \${receipts}
    --> statement-breakpoint
    DO $$ BEGIN
    CREATE TABLE entry_events (
      id uuid PRIMARY KEY,
      revision bigint NOT NULL,
      installation uuid NOT NULL,
      authority integer NOT NULL,
      published boolean NOT NULL DEFAULT false
    );
    CREATE INDEX pending_entry_events ON entry_events(installation, authority, revision) WHERE NOT published;
    END $$
    \`
  }
]

export const migrations = migrate(application.id, steps)
export const verifySchema = verify(application.id, steps)
`,
  "server/Entries.ts": `import { observe } from "@envoyos/runtime/Telemetry"
import * as Sync from "@envoyos/runtime/Sync"
import { ImportRejected } from "@envoyos/sdk/Portability"
import { SyncRejected } from "@envoyos/sdk/Sync"
import { Clock, Effect, Layer } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { SqlClient } from "effect/sql"
import { randomUUID } from "node:crypto"

import { Api, type Entry, EntryMissing } from "../shared/Api.ts"
import { assist } from "./Assistant.ts"
import { backup, transfer } from "./Archive.ts"
import { download, links, share, unshare, upload } from "./Attachments.ts"
import { entries, flush, identity, push, unavailable, write } from "./Journal.ts"

const failure = (error: unknown) =>
  error instanceof SyncRejected || error instanceof ImportRejected || error instanceof EntryMissing
    ? error :
    unavailable()

const group = HttpApiBuilder.group(
  Api,
  "entries",
  Effect.fn(function*(api) {
    const sql = yield* SqlClient.SqlClient
    const find = Effect.fnUntraced(function*(id: string) {
      const [entry] = yield* sql<Entry>\`SELECT * FROM entries WHERE id=\${id}\`
      if (!entry) return yield* new EntryMissing({ id })
      return entry
    })

    return api.handleAll({
      assist: ({payload})=>assist(payload),
      list: () => entries.pipe(observe("document.read"), Effect.tap(() => flush), Effect.mapError(unavailable)),
      create: ({ payload }) =>
        Effect.gen(function*() {
          const id = randomUUID()
          const value = { ...payload, attachment: null, updatedAt: yield* Clock.currentTimeMillis }
          const revision = yield* write(id, 0, value)
          return { ...value, id, revision }
        }).pipe(Effect.tap(() => flush), Effect.mapError(failure)),
      update: ({ params, payload }) =>
        Effect.gen(function*() {
          const entry = yield* find(params.id)
          const value = { ...payload, attachment: entry.attachment, updatedAt: yield* Clock.currentTimeMillis }
          const revision = yield* write(params.id, entry.revision, value)
          return { ...params, ...value, revision }
        }).pipe(Effect.tap(() => flush), Effect.mapError(failure)),
      remove: ({ params }) =>
        Effect.gen(function*() {
          const entry = yield* find(params.id)
          yield* write(params.id, entry.revision, null)
          return params
        }).pipe(Effect.tap(() => flush), Effect.mapError(failure)),
      pull: ({ payload }) =>
        identity.pipe(
          observe("document.read"),
          Effect.flatMap(({ principal }) => Sync.pull("entry", principal, payload)),
          Effect.tap(() => flush),
          Effect.mapError(failure)
        ),
      push: ({ payload }) =>
        identity.pipe(
          Effect.flatMap(({ principal }) => push(principal, payload)),
          Effect.tap(() => flush),
          Effect.mapError(failure)
        ),
      devices: () =>
        identity.pipe(Effect.flatMap(({ principal }) => Sync.devices("entry", principal)), Effect.mapError(failure)),
      revoke: ({ params }) =>
        identity.pipe(
          Effect.flatMap(({ principal }) => Sync.revoke("entry", principal, params.id)),
          Effect.mapError(failure)
        ),
      upload: ({ payload }) => upload(payload).pipe(Effect.mapError(failure)),
      download: ({ params }) => download(params.id).pipe(Effect.mapError(failure)),
      links: () => links.pipe(Effect.mapError(failure)),
      share: ({ params }) => share(params.id).pipe(Effect.mapError(failure)),
      unshare: ({ params }) => unshare(params.id).pipe(Effect.mapError(failure)),
      backup: () => backup.pipe(Effect.mapError(failure)),
      restore: ({ payload }) =>
        transfer(payload).pipe(Effect.tap(() => payload.review ? flush : Effect.void), Effect.mapError(failure))
    })
  })
)

export const routes = HttpApiBuilder.layer(Api, { openapiPath: "/openapi.json" }).pipe(Layer.provide(group))
`,
  "shared/Api.ts": `import { Archive, ImportRejected, ObjectFile, Report } from "@envoyos/sdk/Portability"
import { StoredFile } from "@envoyos/sdk/Storage"
import { Changes, Device, Mutation, Outcome, Pull, SyncRejected } from "@envoyos/sdk/Sync"
import { Schema } from "effect"
import { HttpApi, HttpApiEndpoint, HttpApiGroup } from "effect/http-api"

import { application } from "../app.ts"

export const AssistantInput = Schema.Struct({
  key:Schema.String.check(Schema.isUUID()),
  id:Schema.NullOr(Schema.String.check(Schema.isUUID())),
  content:Schema.String.check(Schema.isMaxLength(100000)),
  action:Schema.Literals(["summarization","rewriting","classification","embeddings","issues"]),
  privacy:Schema.Literals(["private","confidential"])
})

export const Draft = Schema.Struct({
  title: Schema.String.check(Schema.isPattern(/\\S/), Schema.isMaxLength(200)),
  content: Schema.String.check(Schema.isMaxLength(100_000))
})

const params = { id: Schema.String.check(Schema.isUUID()) }
export const Body = Schema.Struct({
  ...Draft.fields,
  updatedAt: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 8_640_000_000_000_000 })),
  attachment: Schema.NullOr(StoredFile)
})
export const Entry = Schema.Struct({ ...params, ...Body.fields, revision: Schema.Int })
export const Upload = Schema.Struct({
  key: params.id,
  name: StoredFile.fields.name,
  mediaType: StoredFile.fields.mediaType,
  base64: ObjectFile.fields.base64
})
export const Grant = Schema.Struct({ ...params, name: Schema.String, expiresAt: Schema.Int })
export const Transfer = Schema.Struct({ archive: Archive, review: Schema.NullOr(Report.fields.review) })

export class EntryMissing extends Schema.TaggedError<EntryMissing>()("EntryMissing", params) {}
export class StorageUnavailable extends Schema.TaggedError<StorageUnavailable>()("StorageUnavailable", {}) {}

const unavailable = StorageUnavailable.annotate({ httpApiStatus: 503 })
const errors = [
  EntryMissing.annotate({ httpApiStatus: 404 }),
  unavailable,
  SyncRejected.annotate({ httpApiStatus: 409 }),
  ImportRejected.annotate({ httpApiStatus: 422 })
]

export const Api = HttpApi.make(application.id).add(
  HttpApiGroup.make("entries").add(
    HttpApiEndpoint.post("assist","/assist",{payload:AssistantInput,success:Schema.Union([
      Schema.Struct({text:Schema.String}),Schema.Struct({failure:Schema.String})
    ])}),
    HttpApiEndpoint.get("list", "/entries", { success: Schema.Array(Entry), error: unavailable }),
    HttpApiEndpoint.post("create", "/entries", { payload: Draft, success: Entry, error: errors }),
    HttpApiEndpoint.put("update", "/entries/:id", { params, payload: Draft, success: Entry, error: errors }),
    HttpApiEndpoint.delete("remove", "/entries/:id", { params, success: Schema.Struct(params), error: errors }),
    HttpApiEndpoint.post("pull", "/sync/pull", { payload: Pull, success: Changes, error: errors }),
    HttpApiEndpoint.post("push", "/sync/push", { payload: Mutation, success: Outcome, error: errors }),
    HttpApiEndpoint.get("devices", "/sync/devices", { success: Schema.Array(Device), error: errors }),
    HttpApiEndpoint.delete("revoke", "/sync/devices/:id", { params, error: errors }),
    HttpApiEndpoint.post("upload", "/attachments", { payload: Upload, success: StoredFile, error: errors }),
    HttpApiEndpoint.get("download", "/attachments/:id", { params, success: ObjectFile, error: errors }),
    HttpApiEndpoint.get("links", "/links", { success: Schema.Array(Grant), error: errors }),
    HttpApiEndpoint.post("share", "/attachments/:id/share", {
      params,
      success: Schema.Struct({ url: Schema.String }),
      error: errors
    }),
    HttpApiEndpoint.delete("unshare", "/links/:id", { params, error: errors }),
    HttpApiEndpoint.get("backup", "/archive", { success: Archive, error: errors }),
    HttpApiEndpoint.post("restore", "/archive", { payload: Transfer, success: Report, error: errors })
  ).prefix("/api")
)

export type Draft = typeof Draft.Type
export type Entry = typeof Entry.Type
`,
  "test/Api.test.ts": `import { assert, it } from "@effect/vitest"
import { authorize } from "@envoyos/runtime/Access"
import { grantUntil } from "@envoyos/testing/Access"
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
