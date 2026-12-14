/**
 * Authentication and session ownership for the streamable HTTP transport.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { blocked } from "@envoyos/database/Capabilities"
import { Database } from "@envoyos/database/Database"
import { denied } from "@envoyos/identity/Contract"
import type { Principal } from "@envoyos/integrations/Authority"
import { and, eq, gt } from "drizzle-orm"
import { Clock, Context, Effect } from "effect"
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
  readonly id: string
  readonly scopes: typeof clients.$inferSelect.scopes
  readonly discovery: typeof clients.$inferSelect.discovery
  readonly principal: Principal
  readonly session?: string
}>()("@envoyos/mcp/Current") {}

const ownsSession = (client: string, session: string, now: number) =>
  and(
    eq(sessions.client, client),
    eq(sessions.digest, session),
    eq(sessions.closed, false),
    gt(sessions.expires, now)
  )

/**
 * Check again before dispatch and before returning data after a long operation.
 *
 * @stability unstable
 * @category guards
 * @since 0.0.1
 */
export const recheck = Effect.fnUntraced(function*(client: Current["Service"]) {
  const db = yield* Database
  const now = yield* Clock.currentTimeMillis
  const [active] = yield* db.select({ id: clients.id }).from(clients).where(and(
    eq(clients.id, client.id),
    eq(clients.revoked, false),
    gt(clients.expires, now)
  ))

  if (!active || (yield* blocked(db, "mcp", client.scopes.map((scope) => scope.app)))) return yield* denied

  if (client.session) {
    const [live] = yield* db.select({ id: sessions.id }).from(sessions).where(
      ownsSession(client.id, client.session, now)
    )

    if (!live) return yield* denied
  }
})

const refuse = (status: number, trace: string) =>
  HttpServerResponse.jsonUnsafe(
    { trace },
    {
      status,
      headers: {
        ...status === 401 ? { "www-authenticate": "Bearer realm=\"EnvoyOS\"" } : {},
        ...status === 429 ? { "retry-after": "60" } : {}
      }
    }
  )

/**
 * Pins a session to its issuing token. The session ID alone never supplies authority.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const authorization = (audience: string, apps: ReadonlyArray<string>) =>
  HttpRouter.middleware<{ provides: Current }>()(
    Effect.gen(function*() {
      const db = yield* Database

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

          const reject = Effect.fnUntraced(function*(status: number) {
            yield* tx.insert(invocations).values({
              client: client.id,
              operation: "access",
              state: "denied",
              trace,
              started: now
            })

            return { status }
          })

          if (
            client.revoked || client.expires <= now ||
            client.scopes.some((s) => !apps.includes(s.app) && s.revision === undefined)
          ) {
            return yield* reject(401)
          }

          if (yield* blocked(tx, "mcp", client.scopes.map((scope) => scope.app))) return yield* reject(403)

          const reset = now >= client.window + 60000

          if (!reset && client.requests >= 60) return yield* reject(429)

          yield* tx.update(clients).set({
            window: reset ? now : client.window,
            requests: reset ? 1 : client.requests + 1
          }).where(eq(clients.id, client.id))

          if (session) {
            const [owned] = yield* tx.select({ id: sessions.id }).from(sessions).where(
              ownsSession(client.id, session, now)
            )

            if (!owned) return yield* reject(404)
          }

          return { client }
        })).pipe(Effect.catch(() => Effect.succeed({ status: 503 })))

        if ("status" in admission) return refuse(admission.status, trace)

        const { client } = admission
        const identity = Current.of({
          id: client.id,
          scopes: client.scopes,
          discovery: client.discovery,
          principal: { owner: client.owner, apps: client.scopes.map((s) => s.app), fresh: false, trace },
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
          }).pipe(Effect.catch(() => Effect.succeed(refuse(503, trace))))
        )

        return response
      })
    })
  ).layer
