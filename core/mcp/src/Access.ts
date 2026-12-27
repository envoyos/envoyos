/**
 * Authentication and session ownership for the streamable HTTP transport.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { history, installations } from "@envoyos/applications/Schema"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { Database, type Transaction } from "@envoyos/database/Database"
import { blockedCapabilities } from "@envoyos/database/schema/Workloads"
import type { Principal } from "@envoyos/integrations/Authority"
import { Forbidden, Missing, Unauthorized } from "@envoyos/sdk/Errors"
import { InstallationId } from "@envoyos/sdk/Identifiers"
import { and, eq, gt, inArray, or } from "drizzle-orm"
import { Clock, Context, Effect, Schema } from "effect"
import { HttpEffect, HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { randomUUID } from "node:crypto"

import { clients, invocations, sessions } from "./Schema.ts"

/**
 * The authenticated client and principal for this request only.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Current extends Context.Service<Current, {
  readonly digest: string
  readonly id: string
  readonly content: ReadonlySet<string>
  readonly scopes: typeof clients.$inferSelect.scopes
  readonly system: typeof clients.$inferSelect.system
  readonly changes: typeof clients.$inferSelect.changes
  readonly discovery: typeof clients.$inferSelect.discovery
  readonly principal: Principal
  readonly session?: string
}>()("@envoyos/mcp/Current") {}

/**
 * The scopes a client may use now, and whether any of them can work again.
 *
 * An installed-app scope keeps its approval across later revisions that left the release digest unchanged and
 * granted no new capability, such as a rename or a disable and enable. It then carries the current revision. An
 * update, a wider grant, a removal or a revision with no history drops that app alone until the owner approves it
 * again, so a new revision never gains tools the owner did not see. An approved scope still drops while its app is
 * inactive, unhealthy, restoring, without a credential or blocked for MCP. Scopes without a revision pass unless
 * blocked. `approved` is false once no scope can work again, which asks the client to authorize again.
 *
 * @internal
 */
export const currentScopes = Effect.fnUntraced(
  function*(db: Transaction | Database["Service"], scopes: Current["Service"]["scopes"]) {
    const apps = scopes.map((scope) => scope.app)
    const ids = apps.filter(Schema.is(InstallationId))
    const rows = ids.length ? yield* db.select().from(installations).where(inArray(installations.id, ids)) : []
    const moved = scopes.flatMap((scope) => {
      const row = rows.find((item) => item.id === scope.app)

      return row && scope.revision !== undefined && row.revision !== scope.revision ? [{ row, scope }] : []
    })
    const snapshots = moved.length ?
      yield* db.select().from(history).where(or(
        ...moved.map(({ row, scope }) => and(eq(history.installation, row.id), eq(history.revision, scope.revision!)))
      )) :
      []
    const blockedApps = yield* db.select({ app: blockedCapabilities.app }).from(blockedCapabilities).where(and(
      eq(blockedCapabilities.capability, "mcp"),
      inArray(blockedCapabilities.app, apps)
    ))

    const approved: Array<Current["Service"]["scopes"][number]> = []
    const live: typeof approved = []

    for (const scope of scopes) {
      const row = rows.find((item) => item.id === scope.app)
      const usable = !blockedApps.some((item) => item.app === scope.app) &&
        (!row || row.status === "active" && row.healthy && row.restoring === null && row.credential !== null)

      if (scope.revision !== undefined) {
        if (!row || row.status === "removed") continue

        const approvedAt = snapshots.filter((item) => item.installation === row.id && item.revision === scope.revision)
        const unchanged = row.revision === scope.revision ||
          approvedAt.length > 0 &&
            approvedAt.every((item) =>
              item.digest === row.digest && row.grants.every((grant) => item.grants.includes(grant))
            )

        if (!unchanged) continue
      }

      const current = row && scope.revision !== undefined ? { ...scope, revision: row.revision } : scope

      approved.push(current)
      if (usable) live.push(current)
    }

    return { scopes: live, approved: approved.length > 0 }
  }
)

const ownsSession = (client: string, session: string, now: number) =>
  and(
    eq(sessions.client, client),
    eq(sessions.digest, session),
    eq(sessions.closed, false),
    gt(sessions.expires, now)
  )

/**
 * Check again before dispatch and before returning data after a long operation. A request that waited for the owner
 * may outlive the access token it came with, so with `waited` a renewed token does not end it. A revoked client, a
 * closed session and a lost scope still do.
 *
 * @stability unstable
 * @category guards
 * @since 0.0.1
 */
export const recheck = Effect.fnUntraced(function*(client: Current["Service"], waited = false) {
  const db = yield* Database
  const now = yield* Clock.currentTimeMillis
  const [active] = yield* db.select({ id: clients.id }).from(clients).where(and(
    eq(clients.id, client.id),
    waited ? undefined : and(eq(clients.digest, client.digest), gt(clients.accessExpires, now)),
    eq(clients.revoked, false),
    gt(clients.expires, now)
  ))

  if (!active) return yield* new Unauthorized()

  // The request's scopes already carry current revisions, so any change since admission shows as a missing scope.
  const { scopes } = yield* currentScopes(db, client.scopes)

  if (
    client.scopes.some((scope) => !scopes.some((item) => item.app === scope.app && item.revision === scope.revision))
  ) return yield* new Forbidden()

  if (client.session) {
    const [live] = yield* db.select({ id: sessions.id }).from(sessions).where(
      ownsSession(client.id, client.session, now)
    )

    if (!live) return yield* new Missing()
  }
})

const refusal = (audience: string) => (status: number, trace: string) =>
  HttpServerResponse.jsonUnsafe(
    { trace },
    {
      status,
      headers: {
        ...status === 401
          ? {
            "www-authenticate": "Bearer resource_metadata=\"" +
              new URL("/.well-known/oauth-protected-resource/mcp", audience).href + "\""
          }
          : {},
        ...status === 429 ? { "retry-after": "60" } : {}
      }
    }
  )

/**
 * Pins a session to its approved client across access token rotation. The session ID alone never supplies authority.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const authorization = <E>(
  audience: string,
  apps: ReadonlyArray<string>,
  prepare: (scopes: Current["Service"]["scopes"]) => Effect.Effect<ReadonlySet<string>, E>
) =>
  HttpRouter.middleware<{ provides: Current }>()(
    Effect.gen(function*() {
      const db = yield* Database

      const refuse = refusal(audience)
      return (route) => Effect.gen(function*() {
        const request = yield* HttpServerRequest.HttpServerRequest
        const { headers } = request
        const trace = randomUUID()
        const bearer = headers.authorization?.match(/^Bearer ([a-zA-Z0-9_-]{43})$/i)?.[1]

        if (headers.origin !== undefined || headers.cookie !== undefined) return refuse(403, trace)
        if (!bearer) return refuse(401, trace)

        const now = yield* Clock.currentTimeMillis
        const handle = headers["mcp-session-id"]
        const session = handle === undefined ? undefined : sha256Base64Url(handle)

        const admission = yield* db.transaction((tx) => Effect.gen(function*() {
          const [client] = yield* tx.select().from(clients).where(and(
            eq(clients.digest, sha256Base64Url(bearer)),
            eq(clients.audience, audience)
          )).for("update")

          if (!client) return { status: 401 } as const

          // One denied row per client per minute keeps a retrying client from growing the activity log.
          const reject = Effect.fnUntraced(function*(status: number) {
            const recent = yield* tx.$count(
              invocations,
              and(
                eq(invocations.client, client.id),
                eq(invocations.operation, "access"),
                eq(invocations.state, "denied"),
                gt(invocations.started, now - 60000)
              )
            )

            if (recent === 0) {
              yield* tx.insert(invocations).values({
                client: client.id,
                operation: "access",
                state: "denied",
                trace,
                started: now
              })
            }

            return { status }
          })

          if (client.revoked || !client.accessExpires || client.accessExpires <= now || client.expires <= now) {
            return yield* reject(401)
          }

          // A static app no longer configured drops alone, as a removed installation does.
          const configured = client.scopes.filter((s) => s.revision !== undefined || apps.includes(s.app))
          const { scopes, approved } = yield* currentScopes(tx, configured)

          // No scope can work again: a 401 makes the client refresh, fail and ask the owner to approve again. EnvoyOS's
          // own tools never lapse, so a client that holds one stays admitted.
          if (!approved && !client.system.length) return yield* reject(401)
          if (!scopes.length && !client.system.length) return yield* reject(403)

          const reset = now >= client.window + 60000

          if (!reset && client.requests >= 60) return yield* reject(429)

          yield* tx.update(clients).set({
            lastUsed: now,
            window: reset ? now : client.window,
            requests: reset ? 1 : client.requests + 1
          }).where(eq(clients.id, client.id))

          if (session) {
            const [owned] = yield* tx.select({ id: sessions.id }).from(sessions).where(
              ownsSession(client.id, session, now)
            )

            if (!owned) return yield* reject(404)
          }

          return { client, scopes }
        })).pipe(
          Effect.tapCause((cause) => Effect.logWarning("MCP admission failed", cause)),
          Effect.catch(() => Effect.succeed({ status: 503 }))
        )

        if ("status" in admission) return refuse(admission.status, trace)

        const { client, scopes } = admission
        const content = yield* prepare(scopes).pipe(
          Effect.tapCause((cause) => Effect.logError("MCP content preparation failed", cause)),
          Effect.orElseSucceed(() => undefined)
        )
        if (!content) return refuse(503, trace)
        const identity = Current.of({
          content,
          id: client.id,
          digest: sha256Base64Url(bearer),
          scopes,
          system: client.system,
          changes: client.changes,
          discovery: client.discovery,
          principal: { owner: client.owner, apps: scopes.map((scope) => scope.app), fresh: false, trace },
          ...session ? { session } : {}
        })

        const response = yield* Effect.provideService(route, Current, identity)

        // Effect attaches a negotiated session ID in its own pre-response hook.

        yield* HttpEffect.appendPreResponseHandler((_, result) =>
          Effect.gen(function*() {
            const issued = result.headers["mcp-session-id"]

            if (!session && issued && result.status === 200) {
              yield* db.insert(sessions).values({
                digest: sha256Base64Url(issued),
                client: client.id,
                started: now,
                expires: Math.min(client.expires, now + 3600000)
              })
            }

            if (session && (result.status === 404 || request.method === "DELETE" && result.status === 204)) {
              yield* db.update(sessions).set({ closed: true }).where(ownsSession(client.id, session, now))
            }

            return HttpServerResponse.setHeader(result, "x-trace", trace)
          }).pipe(
            Effect.tapCause((cause) => Effect.logError("MCP session bookkeeping failed", cause)),
            Effect.catch(() => Effect.succeed(refuse(503, trace)))
          )
        )

        return response
      })
    })
  ).layer
