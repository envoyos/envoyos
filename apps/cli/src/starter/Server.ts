/**
 * Notes API and schema for the standalone CLI.
 * @stability unstable
 * @since 0.0.1
 */

/** @internal */
export const serverFiles = (jobs: boolean) => ({
  "server/Main.ts": `import { NodeRuntime } from "@effect/platform-node"
import { database } from "@envoyos/runtime/Database"
import { installed } from "@envoyos/runtime/Installed"
import { health, server, web } from "@envoyos/runtime/Server"
import { Config, Effect, Layer, Option } from "effect"
import { FetchHttpClient, HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"

import { application } from "../app.ts"
import { routes } from "./Notes.ts"
${jobs ? "import { worker } from \"./Automation.ts\"" : ""}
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
    const auth = yield* installed(application).pipe(Effect.provide(FetchHttpClient.layer))
    const access = auth.protectWith((request, actor) => {
      const read = request.method === "GET" || request.method === "HEAD"
      if (actor.kind !== "owner") return
      return {
        operation: read ? "notes.read" : "notes.write",
        resource: request.url.split("?")[0]
      }
    })
    yield* verifySchema
    ${jobs ? "yield* Effect.forkChild(worker.pipe(Effect.provide(FetchHttpClient.layer), Effect.orDie))" : ""}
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
${jobs ? "import { migration as outbox } from \"@envoyos/runtime/Outbox\"" : ""}
import { application } from "../app.ts"

export const steps = [
  { version: 1, sql: \`
    CREATE TABLE notes (id uuid PRIMARY KEY DEFAULT uuidv7(), title text NOT NULL, content text NOT NULL${
      jobs ? ", trashed boolean NOT NULL DEFAULT false" : ""
    });
    --> statement-breakpoint
    CREATE TABLE saves (operation uuid PRIMARY KEY, digest text NOT NULL, note uuid NOT NULL);
    --> statement-breakpoint
    CREATE TABLE preferences (principal text PRIMARY KEY, compact boolean NOT NULL);${
      jobs ? "\n    --> statement-breakpoint\n    ${outbox}" : ""
    }
  \` }
]

export const migrations = migrate(application.id, steps)
export const verifySchema = verify(application.id, steps)
`,
  "shared/Api.ts": `import { Availability } from "@envoyos/sdk/Capability"
import { Receipt } from "@envoyos/sdk/Notifications"
import { OperationId } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"
import { HttpApi, HttpApiEndpoint, HttpApiGroup } from "effect/http-api"
import { application } from "../app.ts"

const params = { id: Schema.String.check(Schema.isUUID()) }
const fields = {
  title: Schema.NonEmptyString.check(Schema.isMaxLength(200), Schema.isPattern(/\\S/)),
  content: Schema.String.check(Schema.isMaxLength(100000))
}
export const Save = Schema.Struct({ ...fields, operation:OperationId })
export const Note = Schema.Struct({ ...params, ...fields })
export type Note = typeof Note.Type
export const Page = Schema.Struct({items:Schema.Array(Note),next:Schema.NullOr(params.id)})
const Preferences = Schema.Struct({compact:Schema.Boolean})
export const Bootstrap = Schema.Struct({notes:Page,...Preferences.fields})
export class Missing extends Schema.TaggedError<Missing>()("Missing",{}) {}
export class Conflict extends Schema.TaggedError<Conflict>()("Conflict",{}) {}
export class Unavailable extends Schema.TaggedError<Unavailable>()("Unavailable",{}) {}
const error = [
  Missing.annotate({httpApiStatus:404}),
  Conflict.annotate({httpApiStatus:409}),
  Unavailable.annotate({httpApiStatus:503})
]

export const Api = HttpApi.make(application.id).add(
  HttpApiGroup.make("notes").add(
    HttpApiEndpoint.get("reminders","/reminders",{success:Availability,error}),
    HttpApiEndpoint.post("remind","/notes/:id/remind",{params,payload:Schema.Struct({operation:OperationId}),success:Schema.Union([Receipt,Availability]),error}),
    HttpApiEndpoint.get("bootstrap","/bootstrap",{success:Bootstrap,error}),
    HttpApiEndpoint.get("list","/notes",{query:{before:Schema.optionalKey(params.id)},success:Page,error}),
    HttpApiEndpoint.post("create","/notes",{payload:Save,success:Note,error}),
    HttpApiEndpoint.put("update","/notes/:id",{params,payload:Save,success:Note,error}),
    HttpApiEndpoint.delete("remove","/notes/:id",{params,success:Schema.Struct(params),error}),
    HttpApiEndpoint.put("preferences","/preferences",{payload:Preferences,success:Preferences,error}),
    HttpApiEndpoint.get("archive","/archive",{success:Schema.Array(Note),error})
  ).prefix("/api")
)
`,
  "server/Notes.ts": `import { InstalledSession } from "@envoyos/runtime/Installed"
import { notifications } from "@envoyos/runtime/Notifications"
import { discover } from "@envoyos/sdk/Application"
import { Discovery } from "@envoyos/sdk/Capability"
import { Notifications } from "@envoyos/sdk/Notifications"
import { application } from "../app.ts"
import { observe } from "@envoyos/runtime/Telemetry"
${
  jobs
    ? "import { enqueue } from \"@envoyos/runtime/Outbox\"\nimport { cleanup, intent } from \"./Automation.ts\""
    : ""
}
import { Effect, Layer, Option } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { SqlClient } from "effect/sql"
import { createHash } from "node:crypto"
import { Api, Conflict, Missing, Unavailable, type Note, type Save } from "../shared/Api.ts"

const failure = (error:unknown) => error instanceof Missing || error instanceof Conflict ? error : new Unavailable()
const principal = Effect.serviceOption(InstalledSession).pipe(Effect.map(session =>
  Option.isSome(session) ? session.value.actor.id : "local"
))

const reminders = Effect.gen(function*(){
  const discovery = yield* Effect.serviceOption(Discovery)
  if (Option.isNone(discovery)) return {_tag:"NotConfigured"} as const
  return yield* discover(application,"notifications.send","review").pipe(Effect.provideService(Discovery,discovery.value))
})

const group = HttpApiBuilder.group(Api,"notes",Effect.fn(function*(api){
  const sql = yield* SqlClient.SqlClient
  const list = (before?:string) => sql<Note>\`
    SELECT id,title,content FROM notes
    WHERE ${jobs ? "NOT trashed AND " : ""}(\${before ?? null}::uuid IS NULL OR id < \${before ?? null})
    ORDER BY id DESC LIMIT 21
  \`.pipe(Effect.map(rows=>({items:rows.slice(0,20),next:rows.length>20 ? rows[19].id : null})))

  const save = (draft:typeof Save.Type, target?:string) => sql.withTransaction(Effect.gen(function*(){
    const {title,content,operation} = draft
    const digest = createHash("sha256").update(JSON.stringify([target,title,content])).digest("hex")
    const [claim] = yield* sql<{note:string}>\`
      INSERT INTO saves(operation,digest,note) VALUES(\${operation},\${digest},coalesce(\${target ?? null}::uuid,uuidv7()))
      ON CONFLICT DO NOTHING RETURNING note
    \`
    if (!claim) {
      const [prior] = yield* sql<{digest:string;note:string}>\`SELECT digest,note FROM saves WHERE operation=\${operation}\`
      if (prior.digest !== digest) return yield* new Conflict()
      return {id:prior.note,title,content}
    }
    const id = claim.note
    if (target) {
      const rows = yield* sql\`UPDATE notes SET title=\${title},content=\${content} WHERE id=\${id}${
        jobs ? " AND NOT trashed" : ""
      } RETURNING id\`
      if (!rows.length) return yield* new Missing()
    } else {
      yield* sql\`INSERT INTO notes(id,title,content) VALUES(\${id},\${title},\${content})\`
    }
    return {id,title,content}
  })).pipe(Effect.mapError(failure))

  return api.handleAll({
    reminders: () => reminders,
    remind: ({params,payload}) => Effect.gen(function*(){
      const state = yield* reminders
      if (state._tag !== "Available") return state
      const [note] = yield* sql\`SELECT id FROM notes WHERE id=\${params.id}${jobs ? " AND NOT trashed" : ""}\`
      if (!note) return yield* new Missing()
      const session = yield* Effect.serviceOption(InstalledSession)
      if (Option.isNone(session)) return {_tag:"Denied"} as const

      return yield* Effect.gen(function*(){
        const inbox = yield* Notifications
        return yield* inbox.send({
          category:"review",title:"Review a note",summary:"Open Notes to review your saved note.",
          urgency:"normal",dedupe:params.id+"."+payload.operation,group:params.id
        })
      }).pipe(Effect.provide(notifications),Effect.provideService(InstalledSession,session.value),
        Effect.catchTag("ServiceError", error=>Effect.succeed(error.reason==="Denied" ? {_tag:"Denied"} as const : {_tag:"Unavailable"} as const)))
    }).pipe(Effect.mapError(failure)),
    list: ({query}) => list(query.before).pipe(observe("document.read"),Effect.mapError(failure)),
    create: ({payload}) => save(payload),
    update: ({params,payload}) => save(payload,params.id),
    remove: ({params}) => sql.withTransaction(Effect.gen(function*(){
      const {id} = params
      const rows = yield* sql\`${jobs ? "UPDATE notes SET trashed=true" : "DELETE FROM notes"} WHERE id=\${id}${
        jobs ? " AND NOT trashed" : ""
      } RETURNING id\`
      if (!rows.length) return yield* new Missing()
      ${
        jobs ?
          `const session = yield* Effect.serviceOption(InstalledSession)
      if (Option.isSome(session)) {
        const { installation,actor,revision } = session.value
        yield* enqueue(intent(installation,actor.id,revision,id))
      } else yield* cleanup(id)` :
          ""
      }
      return params
    })).pipe(Effect.mapError(failure)),
    preferences: ({payload}) => Effect.gen(function*(){
      const actor = yield* principal
      yield* sql\`INSERT INTO preferences VALUES(\${actor},\${payload.compact})
        ON CONFLICT(principal) DO UPDATE SET compact=excluded.compact\`
      return payload
    }).pipe(Effect.mapError(failure)),
    bootstrap: () => Effect.gen(function*(){
      const actor = yield* principal
      const [row] = yield* sql<{compact:boolean}>\`SELECT compact FROM preferences WHERE principal=\${actor}\`
      return {notes:yield* list(),compact:row?.compact ?? false}
    }).pipe(Effect.mapError(failure)),
    archive: () => sql<Note>\`SELECT id,title,content FROM notes${
      jobs ? " WHERE NOT trashed" : ""
    } ORDER BY id\`.pipe(Effect.mapError(failure))
  })
}))
export const routes = HttpApiBuilder.layer(Api,{openapiPath:"/openapi.json"}).pipe(Layer.provide(group))
`,
  "test/Api.test.ts": `import { Schema } from "effect"
import { expect, it } from "vitest"
import { Save } from "../shared/Api.ts"

it("requires a title and a stable operation identifier", () => {
  const note = {title:"First",content:"",operation:crypto.randomUUID()}
  expect(Schema.is(Save)(note)).toBe(true)
  expect(Schema.is(Save)({...note,title:" "})).toBe(false)
  expect(Schema.is(Save)({...note,operation:""})).toBe(false)
})
`
})
