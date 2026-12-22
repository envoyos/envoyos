/**
 * The generated `server/Sharing.ts`: single-note publication for the installed Notes starter.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The generated `server/Sharing.ts`, the document sharing handlers. With `jobs`, it skips trashed notes.
 * @internal
 */
export const sharing = (jobs: boolean) => `import { InstalledSession } from "@envoyos/runtime/Installed"
import { listDocuments, publishDocument, revokeDocument } from "@envoyos/runtime/Sharing"
import { Conflict, Forbidden, Missing } from "@envoyos/sdk/Errors"
import { Effect, Option } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { SqlClient } from "effect/sql"
import { createHash } from "node:crypto"

import { Api } from "../shared/Api.ts"
import { answer } from "./Failures.ts"
import { workspace } from "./Workspace.ts"

// The signed resolver and the owner's review use the same projection. No browser session travels with a share.
export const resolveNote = Effect.fnUntraced(function*(resource: string, id: string) {
  if (resource !== "note") return undefined

  const sql = yield* SqlClient.SqlClient
  const [note] = yield* sql<{ title: string; content: string }>\`
    SELECT title, content FROM notes WHERE workspace = '_private' AND id = \${id}${jobs ? " AND NOT trashed" : ""}
  \`
  if (!note) return undefined

  const { title, content } = note
  const revision = createHash("sha256").update(JSON.stringify([title, content])).digest("hex")

  return { title, content, revision }
})

const privateNote = Effect.fnUntraced(function*(id: string) {
  const session = yield* Effect.serviceOption(InstalledSession)
  if (Option.isNone(session) || session.value.actor.kind !== "owner") return yield* new Forbidden()
  if ((yield* workspace).name !== "_private") return yield* new Forbidden()

  const view = yield* resolveNote("note", id)
  if (!view) return yield* new Missing()

  return { session: session.value, view }
})

export const sharing = HttpApiBuilder.group(Api, "sharing", (handlers) =>
  handlers.handleAll({
    review: ({ params }) =>
      Effect.gen(function*() {
        const { session, view } = yield* privateNote(params.id)
        const shares = yield* listDocuments("note", params.id).pipe(Effect.provideService(InstalledSession, session))

        return { view, shares }
      }).pipe(answer),
    publish: ({ params, payload }) =>
      Effect.gen(function*() {
        const { session, view } = yield* privateNote(params.id)
        if (view.revision !== payload.revision) return yield* new Conflict()

        const { id, url } = yield* publishDocument("note", params.id, view.revision, payload.options).pipe(
          Effect.provideService(InstalledSession, session)
        )

        return { id, url }
      }).pipe(answer),
    revoke: ({ params }) =>
      Effect.gen(function*() {
        const { session } = yield* privateNote(params.id)

        yield* revokeDocument("note", params.id, params.share).pipe(Effect.provideService(InstalledSession, session))

        return { id: params.share }
      }).pipe(answer)
  }))
`
