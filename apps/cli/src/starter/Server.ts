/**
 * Notes API and schema for the standalone CLI.
 * @stability unstable
 * @since 0.0.1
 */

import { sharingServer } from "./Sharing.ts"

/** @internal */
export const serverFiles = (jobs: boolean) => ({
  "server/Sharing.ts": sharingServer(jobs),
  "server/Main.ts": `import { NodeRuntime } from "@effect/platform-node"
import { database } from "@envoyos/runtime/Database"
import { installed } from "@envoyos/runtime/Installed"
import { health, server, web } from "@envoyos/runtime/Server"
import { documentResolver } from "@envoyos/runtime/Sharing"
import { Config, Effect, Layer, Option, Schedule } from "effect"
import { FetchHttpClient, HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"

import { application } from "../app.ts"
import { routes } from "./Notes.ts"
import { resolveNote } from "./Sharing.ts"
import { expireTrials, scope } from "./Workspace.ts"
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
    const auth = yield* installed(application, {allowGuests:true}).pipe(Effect.provide(FetchHttpClient.layer))
    const access = auth.protectWith(scope)
    yield* verifySchema
    yield* Effect.forkChild(expireTrials.pipe(
      Effect.catch(() => Effect.logWarning("Test workspace cleanup failed")),
      Effect.repeat(Schedule.spaced("1 hour"))
    ))
    const browser = application.surfaces.some((surface: string) => surface === "web")
    const app = Layer.mergeAll(
      health(application, verifySchema),
      auth.routes,
      documentResolver(resolveNote),
      routes.pipe(Layer.provide(access)),
      browser ? web(application) : Layer.empty
    )
    const serve = HttpRouter.serve(app, { disableLogger: true }).pipe(Layer.provide(server), Layer.launch)
    ${
      jobs
        ? `// A permanent worker failure ends the process with the server, so the container restarts.
    return yield* Effect.all([serve, worker.pipe(Effect.provide(FetchHttpClient.layer))], {
      concurrency: "unbounded",
      discard: true
    })`
        : "return yield* serve"
    }
  }

  yield* Config.Literals(["127.0.0.1", "localhost", "::1"], "HOST").pipe(Config.withDefault("127.0.0.1"))
  yield* migrations

  return yield* HttpRouter.serve(Layer.mergeAll(routes, health(application, verifySchema, {local:true}), localOnly)).pipe(
    Layer.provide(server),
    Layer.launch
  )
})

program.pipe(Effect.scoped, Effect.provide(database), NodeRuntime.runMain)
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
    CREATE TABLE trials (workspace text PRIMARY KEY, expires bigint NOT NULL);
    --> statement-breakpoint
    CREATE TABLE notes (workspace text NOT NULL, id uuid PRIMARY KEY DEFAULT uuidv7(), title text NOT NULL, content text NOT NULL${
      jobs ? ", trashed boolean NOT NULL DEFAULT false" : ""
    });
    --> statement-breakpoint
    CREATE INDEX notes_by_workspace ON notes (workspace, id);
    --> statement-breakpoint
    CREATE TABLE saves (workspace text NOT NULL, principal text NOT NULL, operation uuid NOT NULL, digest text NOT NULL, note uuid NOT NULL, PRIMARY KEY(workspace,principal,operation));
    --> statement-breakpoint
    CREATE TABLE preferences (workspace text NOT NULL, principal text NOT NULL, compact boolean NOT NULL, PRIMARY KEY(workspace,principal));${
      jobs ? "\n    --> statement-breakpoint\n    ${outbox}" : ""
    }
  \` }
]

export const migrations = migrate(application.id, steps)
export const verifySchema = verify(application.id, steps)
`,
  "shared/Api.ts": `import { Availability } from "@envoyos/sdk/Capability"
import { Receipt } from "@envoyos/sdk/Notifications"
import { DocumentGrant, DocumentView, DocumentShares } from "@envoyos/sdk/Sharing"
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
export const Bootstrap = Schema.Struct({
  notes:Page, ...Preferences.fields, workspace:Schema.String, owner:Schema.Boolean, writable:Schema.Boolean, expires:Schema.NullOr(Schema.Number)
})
export class Forbidden extends Schema.TaggedError<Forbidden>()("Forbidden",{}) {}
export class Missing extends Schema.TaggedError<Missing>()("Missing",{}) {}
export class Conflict extends Schema.TaggedError<Conflict>()("Conflict",{}) {}
export class Unavailable extends Schema.TaggedError<Unavailable>()("Unavailable",{}) {}
const error = [
  Forbidden.annotate({httpApiStatus:403}),
  Missing.annotate({httpApiStatus:404}),
  Conflict.annotate({httpApiStatus:409}),
  Unavailable.annotate({httpApiStatus:503})
]

export const Review = Schema.Struct({view:DocumentView,shares:DocumentShares})
const Publish = Schema.Struct({revision:DocumentView.fields.revision,options:DocumentGrant})
const Published = Schema.Struct({id:params.id,url:Schema.String})

export const Api = HttpApi.make(application.id).add(
  HttpApiGroup.make("sharing").add(
    HttpApiEndpoint.get("review","/notes/:id/shares",{params,success:Review,error}),
    HttpApiEndpoint.post("publish","/notes/:id/shares",{params,payload:Publish,success:Published,error}),
    HttpApiEndpoint.delete("revoke","/notes/:id/shares/:share",{
      params:{...params,share:params.id},success:Schema.Struct(params),error
    })
  ).prefix("/api"),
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
  "server/Workspace.ts": `import { InstalledSession } from "@envoyos/runtime/Installed"
import { Clock, Effect, Option } from "effect"
import { HttpServerRequest } from "effect/http"
import { SqlClient } from "effect/sql"

import { Forbidden } from "../shared/Api.ts"

export const scope = (request: HttpServerRequest.HttpServerRequest) => {
  const read = request.method === "GET" || request.method === "HEAD"
  const resource = request.url.split("?")[0]
  const preferences = request.method === "PUT" && resource === "/api/preferences"
  return {operation:read || preferences ? "notes.read" : "notes.write",resource}
}

// Private notes live outside the namespace accepted by the invitation form.
const named = (name: string) => /^[a-z][a-z0-9-]{0,47}$/.test(name) && !name.startsWith("test-")

export const workspace = Effect.gen(function*() {
  const request = yield* HttpServerRequest.HttpServerRequest
  const requested = new URLSearchParams(request.url.split("?")[1] ?? "").get("workspace")
  const session = Option.getOrUndefined(yield* Effect.serviceOption(InstalledSession))
  const principal = session?.actor.id ?? "local"
  const owner = !session || session.actor.kind === "owner"

  if (owner) {
    if (requested !== null && !named(requested)) return yield* new Forbidden()
    return { name: requested ?? "_private", principal, owner, writable: true, expires: null }
  }

  const grant = session.grant
  const now = yield* Clock.currentTimeMillis
  if (!grant || grant.expires <= now || !grant.actions.includes("notes.read")) return yield* new Forbidden()
  const name = grant.workspace
  if (requested !== null && requested !== name) return yield* new Forbidden()
  if (grant.tester ? name !== "test-" + grant.id : !named(name)) return yield* new Forbidden()

  if (grant.tester) {
    const sql = yield* SqlClient.SqlClient
    // Retain this lock through a mutation so expiry cannot leave a late write behind.
    if (request.method!=="GET" && request.method!=="HEAD") {
      yield* sql\`SELECT pg_advisory_xact_lock(hashtextextended(\${name},0))\`
      if (grant.expires <= (yield* Clock.currentTimeMillis)) return yield* new Forbidden()
    }

    // Only the first concurrent request seeds this workspace. Deleting the sample never reseeds it.
    yield* sql\`
      WITH created AS (
        INSERT INTO trials(workspace,expires) VALUES(\${name},\${grant.expires})
        ON CONFLICT DO NOTHING RETURNING workspace
      )
      INSERT INTO notes(workspace,title,content)
      SELECT workspace,'Sample itinerary','Try editing this fictional trip to Juniper Island.' FROM created
    \`
  }

  return { name, principal, owner, writable: grant.actions.includes("notes.write"), expires: grant.expires }
})

export const expireTrials = Effect.gen(function*(){
  const sql = yield* SqlClient.SqlClient
  const now = yield* Clock.currentTimeMillis

  yield* sql.withTransaction(Effect.gen(function*(){
    const expired = yield* sql<{workspace:string}>\`SELECT workspace FROM trials WHERE expires<=\${now} ORDER BY workspace\`
    for (const {workspace} of expired) {
      yield* sql\`SELECT pg_advisory_xact_lock(hashtextextended(\${workspace},0))\`
      yield* sql\`DELETE FROM trials WHERE workspace=\${workspace}\`
      yield* sql\`DELETE FROM notes WHERE workspace=\${workspace}\`
      yield* sql\`DELETE FROM saves WHERE workspace=\${workspace}\`
      yield* sql\`DELETE FROM preferences WHERE workspace=\${workspace}\`
    }
  }))
})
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
import { workspace } from "./Workspace.ts"
import { sharing } from "./Sharing.ts"
import { Api, Conflict, Forbidden, Missing, Unavailable, type Note, type Save } from "../shared/Api.ts"

const failure = (error:unknown) => error instanceof Forbidden || error instanceof Missing || error instanceof Conflict ? error : new Unavailable()
const reminders = Effect.gen(function*(){
  const session = yield* Effect.serviceOption(InstalledSession)
  if (Option.isSome(session) && session.value.actor.kind !== "owner") return {_tag:"Denied"} as const
  const discovery = yield* Effect.serviceOption(Discovery)
  if (Option.isNone(discovery)) return {_tag:"NotConfigured"} as const
  return yield* discover(application,"notifications.send","review").pipe(Effect.provideService(Discovery,discovery.value))
})

const group = HttpApiBuilder.group(Api,"notes",Effect.fn(function*(api){
  const sql = yield* SqlClient.SqlClient
  const list = (name:string,before?:string) => sql<Note>\`
    SELECT id,title,content FROM notes
    WHERE workspace=\${name} AND ${
      jobs ? "NOT trashed AND " : ""
    }(\${before ?? null}::uuid IS NULL OR id < \${before ?? null})
    ORDER BY id DESC LIMIT 21
  \`.pipe(Effect.map(rows=>({items:rows.slice(0,20),next:rows.length>20 ? rows[19].id : null})))

  const save = (draft:typeof Save.Type, target?:string) => sql.withTransaction(Effect.gen(function*(){
    const {name,principal,writable} = yield* workspace
    if (!writable) return yield* new Forbidden()
    const {title,content,operation} = draft
    const digest = createHash("sha256").update(JSON.stringify([target,title,content])).digest("hex")
    const [claim] = yield* sql<{note:string}>\`
      INSERT INTO saves(workspace,principal,operation,digest,note) VALUES(\${name},\${principal},\${operation},\${digest},coalesce(\${target ?? null}::uuid,uuidv7()))
      ON CONFLICT DO NOTHING RETURNING note
    \`
    if (!claim) {
      const [prior] = yield* sql<{digest:string;note:string}>\`SELECT digest,note FROM saves WHERE workspace=\${name} AND principal=\${principal} AND operation=\${operation}\`
      if (prior.digest !== digest) return yield* new Conflict()
      return {id:prior.note,title,content}
    }
    const id = claim.note
    if (target) {
      const rows = yield* sql\`UPDATE notes SET title=\${title},content=\${content} WHERE workspace=\${name} AND id=\${id}${
        jobs ? " AND NOT trashed" : ""
      } RETURNING id\`
      if (!rows.length) return yield* new Missing()
    } else {
      yield* sql\`INSERT INTO notes(workspace,id,title,content) VALUES(\${name},\${id},\${title},\${content})\`
    }
    return {id,title,content}
  })).pipe(Effect.mapError(failure))

  return api.handleAll({
    reminders: () => reminders,
    remind: ({params,payload}) => Effect.gen(function*(){
      const state = yield* reminders
      if (state._tag !== "Available") return state
      const {name} = yield* workspace
      const [note] = yield* sql\`SELECT id FROM notes WHERE workspace=\${name} AND id=\${params.id}${
        jobs ? " AND NOT trashed" : ""
      }\`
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
    list: ({query}) => Effect.gen(function*(){
      const {name,owner} = yield* workspace
      const read = list(name,query.before)
      return yield* (owner ? read.pipe(observe("document.read")) : read)
    }).pipe(Effect.mapError(failure)),
    create: ({payload}) => save(payload),
    update: ({params,payload}) => save(payload,params.id),
    remove: ({params}) => sql.withTransaction(Effect.gen(function*(){
      const {name,writable} = yield* workspace
      if (!writable) return yield* new Forbidden()
      const {id} = params
      const rows = yield* sql\`${
        jobs ? "UPDATE notes SET trashed=true" : "DELETE FROM notes"
      } WHERE workspace=\${name} AND id=\${id}${jobs ? " AND NOT trashed" : ""} RETURNING id\`
      if (!rows.length) return yield* new Missing()
      ${
        jobs ?
          `const session = yield* Effect.serviceOption(InstalledSession)
      if (Option.isSome(session) && session.value.actor.kind === "owner") {
        const { installation,actor,revision } = session.value
        yield* enqueue(intent(installation,actor.id,revision,id,name))
      } else yield* cleanup(id,name)` :
          ""
      }
      return params
    })).pipe(Effect.mapError(failure)),
    preferences: ({payload}) => sql.withTransaction(Effect.gen(function*(){
      const {principal:actor,name} = yield* workspace
      yield* sql\`INSERT INTO preferences VALUES(\${name},\${actor},\${payload.compact})
        ON CONFLICT(workspace,principal) DO UPDATE SET compact=excluded.compact\`
      return payload
    })).pipe(Effect.mapError(failure)),
    bootstrap: () => Effect.gen(function*(){
      const {principal:actor,name,owner,writable,expires} = yield* workspace
      const [row] = yield* sql<{compact:boolean}>\`SELECT compact FROM preferences WHERE workspace=\${name} AND principal=\${actor}\`
      return {notes:yield* list(name),compact:row?.compact ?? false,workspace:name,owner,writable,expires}
    }).pipe(Effect.mapError(failure)),
    archive: () => Effect.gen(function*(){
      const {name} = yield* workspace
      return yield* sql<Note>\`SELECT id,title,content FROM notes WHERE workspace=\${name}${
        jobs ? " AND NOT trashed" : ""
      } ORDER BY id\`
    }).pipe(Effect.mapError(failure))
  })
}))
export const routes = HttpApiBuilder.layer(Api,{openapiPath:"/openapi.json"}).pipe(Layer.provide([group,sharing]))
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
