/**
 * The generated `server/Workspace.ts`: which notes a request may read or change, and test workspace expiry.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The generated `server/Workspace.ts`, which resolves the request's workspace and its operation scope.
 * @internal
 */
export const workspace = `import { InstalledSession } from "@envoyos/runtime/Installed"
import { Forbidden } from "@envoyos/sdk/Errors"
import { Clock, Effect, Option } from "effect"
import { HttpServerRequest } from "effect/http"
import { SqlClient } from "effect/sql"

export const scope = (request: HttpServerRequest.HttpServerRequest) => {
  const read = request.method === "GET" || request.method === "HEAD"
  const resource = request.url.split("?")[0]
  const preferences = request.method === "PUT" && resource === "/api/preferences"

  return { operation: read || preferences ? "notes.read" : "notes.write", resource }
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
    if (request.method !== "GET" && request.method !== "HEAD") {
      yield* sql\`SELECT pg_advisory_xact_lock(hashtextextended(\${name}, 0))\`
      if (grant.expires <= (yield* Clock.currentTimeMillis)) return yield* new Forbidden()
    }

    // A renewed grant extends the trial, so its data stays until the grant ends. Only the request that creates the
    // trial seeds it, and deleting the sample never reseeds it.
    yield* sql\`
      WITH trial AS (
        INSERT INTO trials (workspace, expires) VALUES (\${name}, \${grant.expires})
        ON CONFLICT (workspace) DO UPDATE SET expires = greatest(trials.expires, excluded.expires)
        RETURNING workspace, xmax = 0 AS created
      )
      INSERT INTO notes (workspace, title, content)
      SELECT workspace, 'Sample itinerary', 'Try editing this fictional trip to Juniper Island.' FROM trial WHERE created
    \`
  }

  return { name, principal, owner, writable: grant.actions.includes("notes.write"), expires: grant.expires }
})

export const expireTrials = Effect.gen(function*() {
  const sql = yield* SqlClient.SqlClient
  const now = yield* Clock.currentTimeMillis

  yield* sql.withTransaction(Effect.gen(function*() {
    const expired = yield* sql<{ workspace: string }>\`
      SELECT workspace FROM trials WHERE expires <= \${now} ORDER BY workspace
    \`

    for (const { workspace } of expired) {
      yield* sql\`SELECT pg_advisory_xact_lock(hashtextextended(\${workspace}, 0))\`

      // A request may have renewed the trial before this transaction took the lock.
      const removed = yield* sql\`
        DELETE FROM trials WHERE workspace = \${workspace} AND expires <= \${now} RETURNING workspace
      \`
      if (!removed.length) continue

      yield* sql\`DELETE FROM notes WHERE workspace = \${workspace}\`
      yield* sql\`DELETE FROM saves WHERE workspace = \${workspace}\`
      yield* sql\`DELETE FROM preferences WHERE workspace = \${workspace}\`
    }
  }))
})
`
