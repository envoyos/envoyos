/**
 * The generated `server/Notes.ts`: the Notes handlers.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The generated `server/Notes.ts`, the Notes handlers. With `jobs`, a delete trashes the note and enqueues its cleanup.
 * @internal
 */
export const notes = (jobs: boolean) => {
  // A background app soft-deletes, so every read skips notes waiting for cleanup.
  const live = jobs ? " AND NOT trashed" : ""

  return `import { InstalledSession } from "@envoyos/runtime/Installed"
import { notifications } from "@envoyos/runtime/Notifications"
${
  jobs
    ? "import { enqueue } from \"@envoyos/runtime/Outbox\"\n"
    : ""
}import { observe } from "@envoyos/runtime/Telemetry"
import { discover } from "@envoyos/sdk/Application"
import { Discovery } from "@envoyos/sdk/Capability"
import { Conflict, Forbidden, Missing } from "@envoyos/sdk/Errors"
import { Notifications } from "@envoyos/sdk/Notifications"
import { Effect, Layer, Option } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { SqlClient } from "effect/sql"
import { createHash } from "node:crypto"

import { application } from "../app.ts"
import { Api, type Note, type Save } from "../shared/Api.ts"
${jobs ? "import { cleanup, intent } from \"./Automation.ts\"\n" : ""}import { answer } from "./Failures.ts"
import { sharing } from "./Sharing.ts"
import { workspace } from "./Workspace.ts"

const reminders = Effect.gen(function*() {
  const session = yield* Effect.serviceOption(InstalledSession)
  if (Option.isSome(session) && session.value.actor.kind !== "owner") return { _tag: "Denied" } as const

  const discovery = yield* Effect.serviceOption(Discovery)
  if (Option.isNone(discovery)) return { _tag: "NotConfigured" } as const

  return yield* discover(application, "notifications.send", "review").pipe(
    Effect.provideService(Discovery, discovery.value)
  )
})

const group = HttpApiBuilder.group(
  Api,
  "notes",
  Effect.fn(function*(handlers) {
    const sql = yield* SqlClient.SqlClient

    const page = (name: string, before?: string) =>
      sql<typeof Note.Type>\`
        SELECT id, title, content FROM notes
        WHERE workspace = \${name}${live} AND (\${before ?? null}::uuid IS NULL OR id < \${before ?? null})
        ORDER BY id DESC LIMIT 21
      \`.pipe(Effect.map((rows) => ({ items: rows.slice(0, 20), next: rows.length > 20 ? rows[19].id : null })))

    const save = (draft: typeof Save.Type, target?: string) =>
      sql.withTransaction(Effect.gen(function*() {
        const { name, principal, writable } = yield* workspace
        if (!writable) return yield* new Forbidden()

        const { title, content, operation } = draft
        const digest = createHash("sha256").update(JSON.stringify([target, title, content])).digest("hex")
        const [claim] = yield* sql<{ note: string }>\`
          INSERT INTO saves (workspace, principal, operation, digest, note)
          VALUES (\${name}, \${principal}, \${operation}, \${digest}, coalesce(\${target ?? null}::uuid, uuidv7()))
          ON CONFLICT DO NOTHING RETURNING note
        \`

        if (!claim) {
          const [prior] = yield* sql<{ digest: string; note: string }>\`
            SELECT digest, note FROM saves
            WHERE workspace = \${name} AND principal = \${principal} AND operation = \${operation}
          \`
          if (prior.digest !== digest) return yield* new Conflict()

          return { id: prior.note, title, content }
        }

        const id = claim.note
        if (target) {
          const rows = yield* sql\`
            UPDATE notes SET title = \${title}, content = \${content}
            WHERE workspace = \${name} AND id = \${id}${live} RETURNING id
          \`
          if (!rows.length) return yield* new Missing()
        } else {
          yield* sql\`INSERT INTO notes (workspace, id, title, content) VALUES (\${name}, \${id}, \${title}, \${content})\`
        }

        return { id, title, content }
      })).pipe(answer)

    return handlers.handleAll({
      workspace: () =>
        Effect.gen(function*() {
          const { principal, name, owner, writable, expires } = yield* workspace
          const [row] = yield* sql<{ compact: boolean }>\`
            SELECT compact FROM preferences WHERE workspace = \${name} AND principal = \${principal}
          \`

          return { name, owner, writable, expires, compact: row?.compact ?? false }
        }).pipe(answer),
      list: ({ query }) =>
        Effect.gen(function*() {
          const { name, owner } = yield* workspace
          const read = page(name, query.before)

          return yield* owner ? read.pipe(observe("document.read")) : read
        }).pipe(answer),
      read: ({ params }) =>
        Effect.gen(function*() {
          const { name, owner } = yield* workspace
          const read = sql<typeof Note.Type>\`
            SELECT id, title, content FROM notes WHERE workspace = \${name} AND id = \${params.id}${live}
          \`
          const [note] = yield* owner ? read.pipe(observe("document.read")) : read
          if (!note) return yield* new Missing()

          return note
        }).pipe(answer),
      create: ({ payload }) => save(payload),
      update: ({ params, payload }) => save(payload, params.id),
      remove: ({ params }) =>
        sql.withTransaction(Effect.gen(function*() {
          const { name, writable } = yield* workspace
          if (!writable) return yield* new Forbidden()

          const rows = yield* sql\`
            ${
              jobs ? "UPDATE notes SET trashed = true" : "DELETE FROM notes"
            } WHERE workspace = \${name} AND id = \${params.id}${live}
            RETURNING id
          \`
          if (!rows.length) return yield* new Missing()
${
  jobs
    ? `
          // An owner's delete runs cleanup as a job in the same transaction. Others clean up at once.
          const session = yield* Effect.serviceOption(InstalledSession)
          if (Option.isSome(session) && session.value.actor.kind === "owner") {
            const { installation, actor, revision } = session.value
            yield* enqueue(intent(installation, actor.id, revision, params.id, name))
          } else {
            yield* cleanup(params.id, name)
          }
`
    : ""
}
          return params
        })).pipe(answer),
      preferences: ({ payload }) =>
        Effect.gen(function*() {
          const { principal, name } = yield* workspace

          yield* sql\`
            INSERT INTO preferences VALUES (\${name}, \${principal}, \${payload.compact})
            ON CONFLICT (workspace, principal) DO UPDATE SET compact = excluded.compact
          \`

          return payload
        }).pipe(answer),
      archive: () =>
        Effect.gen(function*() {
          const { name } = yield* workspace

          return yield* sql<typeof Note.Type>\`
            SELECT id, title, content FROM notes WHERE workspace = \${name}${live} ORDER BY id
          \`
        }).pipe(answer),
      reminders: () => reminders,
      remind: ({ params, payload }) =>
        Effect.gen(function*() {
          const state = yield* reminders
          if (state._tag !== "Available") return state

          const { name } = yield* workspace
          const [note] = yield* sql\`
            SELECT id FROM notes WHERE workspace = \${name} AND id = \${params.id}${live}
          \`
          if (!note) return yield* new Missing()

          const session = yield* Effect.serviceOption(InstalledSession)
          if (Option.isNone(session)) return { _tag: "Denied" } as const

          return yield* Effect.gen(function*() {
            const inbox = yield* Notifications

            return yield* inbox.send({
              category: "review",
              title: "Review a note",
              summary: "Open Notes to review your saved note.",
              urgency: "normal",
              dedupe: params.id + "." + payload.operation,
              group: params.id
            })
          }).pipe(
            Effect.provide(notifications),
            Effect.provideService(InstalledSession, session.value),
            Effect.catchTag("ServiceError", (error) =>
              Effect.succeed(
                error.reason === "Denied" ? { _tag: "Denied" } as const : { _tag: "Unavailable" } as const
              ))
          )
        }).pipe(answer)
    })
  })
)

export const routes = HttpApiBuilder.layer(Api, { openapiPath: "/openapi.json" }).pipe(Layer.provide([group, sharing]))
`
}
