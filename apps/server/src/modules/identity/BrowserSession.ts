/**
 * Request-scoped identity and browser redirects.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { active, allowsLogin } from "@envoyos/applications/Registry"
import { opaqueToken } from "@envoyos/crypto/Random"
import { Database, type Transaction } from "@envoyos/database/Database"
import { currentTraceId, submissionTrace } from "@envoyos/database/TraceContext"
import { demoAllowed } from "@envoyos/identity/access/Invitations"
import type { Call } from "@envoyos/identity/Contract"
import { appCookie, beginFlow, exchange, familyCookie, issueCode, proof, resolve } from "@envoyos/identity/Sessions"
import { Conflict, Forbidden, Unauthorized } from "@envoyos/sdk/Errors"
import { sql } from "drizzle-orm"
import { Clock, type Duration, Effect } from "effect"
import { HttpServerRequest, HttpServerResponse } from "effect/http"

import type { ServerConfig } from "../../config/ServerConfig.ts"

/**
 * Host-only cookie name used for device preferences.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const deviceCookie = "__Host-preferences"

type Request = HttpServerRequest.HttpServerRequest

/**
 * Sets a secure HTTP-only cookie with a bounded lifetime.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const cookie = (name: string, value: string, age: Duration.Input = "7 days") =>
  HttpServerResponse.setCookieUnsafe(name, value, {
    path: "/",
    secure: true,
    httpOnly: true,
    sameSite: "lax",
    maxAge: age
  })

/**
 * Builds the transaction context with request origin, clock and trace ID.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const context = Effect.fnUntraced(function*(tx: Transaction, request: Request, apps: ReadonlyArray<string>) {
  const now = yield* Clock.currentTimeMillis
  const traceId = yield* currentTraceId

  if (request.method !== "GET") {
    const origin = yield* submissionTrace

    yield* tx.execute(sql`select set_config('workspace.trace',${traceId},true),
      set_config('workspace.originating_span',${origin ?? ""},true)`)
  }

  return { tx, now, traceId, actor: undefined, apps, origin: "https://" + request.headers.host } satisfies Call
})

/** Verify the cookie and proof before applying surface-specific guest policy.
 * @internal
 */
export const verifiedSession = Effect.fnUntraced(function*(call: Call, request: Request, app: string) {
  const token = request.cookies[appCookie(app)]
  const session = yield* resolve(call, token, app, request.headers.host)
  if (!session || !token) return yield* new Unauthorized()
  if (request.headers.authorization !== undefined) return yield* new Unauthorized()
  const actor = session.actor
  const csrf = proof(token, app)
  if (request.method === "POST" && (!request.headers.origin || request.headers["x-csrf"] !== csrf)) {
    return yield* new Unauthorized()
  }
  return { actor, csrf }
})

/**
 * Checks app membership, active grants and POST origin proof before returning the actor.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const appSession = Effect.fnUntraced(function*(call: Call, request: Request, app: string) {
  const { actor, csrf } = yield* verifiedSession(call, request, app)
  if (actor.kind === "guest" && app !== "share" && !(yield* demoAllowed(call, actor.id, app))) {
    return yield* new Forbidden()
  }
  return { actor, csrf }
})

/**
 * Runs a browser operation within an authenticated transaction and restricts system access to the owner.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const session = Effect.fnUntraced(
  function*<A, E, R>(
    apps: ReadonlyArray<string>,
    app: string,
    work: (call: Call, device: string) => Effect.Effect<A, E, R>
  ) {
    const db = yield* Database
    const request = yield* HttpServerRequest.HttpServerRequest
    if (!request.cookies[appCookie(app)]) return yield* new Unauthorized()
    const device = request.cookies[deviceCookie] ?? ""
    return yield* db.transaction((tx) => Effect.gen(function*() {
      const call = yield* context(tx, request, apps)
      const { actor } = yield* appSession(call, request, app)
      if (app === "system" && actor.kind !== "owner") return yield* new Forbidden()
      return yield* work({ ...call, actor }, device)
    }))
  }
)

/**
 * Handles sign-in redirects and exchanges the authorization code at the registered host.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const navigation = Effect.fnUntraced(function*(config: ServerConfig) {
  const request = yield* HttpServerRequest.HttpServerRequest
  const db = yield* Database
  const host = request.headers.host
  const base = "https://" + host
  const { api, home, console: consoleOrigin, share: shareOrigin } = config.branding.origins
  const url = new URL(request.url, base)
  // A sign-in request that cannot proceed leaves the browser without a session, so it answers 401.
  if (url.origin !== base) return yield* new Unauthorized()
  const query = url.searchParams
  const state = query.get("state") ?? ""
  const apps = config.apps.map((a) => a.id)

  return yield* db.transaction((tx) => Effect.gen(function*() {
    const call = yield* context(tx, request, apps)
    if (url.pathname === "/auth/authorize" && base === home) {
      if (!/^[a-zA-Z0-9_-]{43}$/.test(state)) return yield* new Unauthorized()
      const session = yield* resolve(call, request.cookies[familyCookie])
      if (!session) return HttpServerResponse.redirect(home + "/auth?continue=" + state)
      const flow = yield* issueCode(call, state, session.id)
      if (flow.app.startsWith("installed:")) {
        const installation = yield* active(call, flow.app.split(":")[1])
        if (
          flow.app !== "installed:" + installation.id + ":" + installation.revision ||
          flow.callback !== installation.origin + "/auth/callback"
        ) return yield* new Conflict()
        if (!(yield* allowsLogin({ ...call, actor: session.actor }, installation))) return yield* new Forbidden()
      }

      return HttpServerResponse.redirect(flow.location).pipe(
        HttpServerResponse.setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" })
      )
    }
    const share = base === shareOrigin
    const [, prefix, route] = url.pathname.split("/")
    const app = share ? "share" : prefix
    const action = share ? prefix : route
    const proxy = base !== api && !share
    const entry = config.apps.find((a) => a.id === app)
    if (!share && !entry && app !== "system") return yield* new Unauthorized()
    if (app === "system" && proxy) return yield* new Unauthorized()
    if (proxy && (!entry?.proxy || entry.host + config.suffix !== host)) return yield* new Unauthorized()
    const callback = base + (share ? "" : proxy ? "/api" : "/" + app) + "/callback"
    const key = "__Host-flow-" + app
    if (action === "login") {
      const destination = app === "system" ? query.get("destination") : null
      if (destination === "console" || destination === "home") query.delete("destination")
      const consent = destination === "console" ? query.get("authorize") : null
      if (consent && /^[\w-]{43}$/.test(consent)) query.delete("authorize")

      if ([...query.keys()].some((k) => k !== "app") || (query.has("app") && query.get("app") !== app)) {
        return yield* new Unauthorized()
      }
      const flow = yield* beginFlow(call, app, callback)
      return HttpServerResponse.redirect(home + (consent ? "/auth?continue=" : "/auth/authorize?state=") + flow.state)
        .pipe(
          cookie(
            key,
            destination ? destination + "." + (consent ? consent + "." : "") + flow.nonce : flow.nonce,
            "5 minutes"
          )
        )
    }
    if (action === "callback") {
      const saved = request.cookies[key]
      const target = app === "system" ? /^(console|home)\./.exec(saved ?? "") : null
      const consent = target?.[1] === "console" ? /^console\.([\w-]{43})\./.exec(saved ?? "") : null
      const nonce = saved?.slice(consent?.[0].length ?? target?.[0].length ?? 0)
      if (!nonce) return yield* new Unauthorized()
      const { token, actor } = yield* exchange(call, app, host, callback, state, query.get("code") ?? "", nonce)
      if (actor.kind === "guest" && !share && !(app === "system" && target?.[1] === "home")) {
        if (!(yield* demoAllowed(call, actor.id, app))) return yield* new Forbidden()
      }
      const destination = consent ? consoleOrigin + "/mcp?authorize=" + consent[1] : target
        ? (target[1] === "console" ? consoleOrigin : home) + "/"
        : share
        ? base + "/"
        : entry
        ? "https://" + entry.host + config.suffix + "/"
        : base + "/docs"
      const response = HttpServerResponse.redirect(destination).pipe(
        cookie(key, "", "0 seconds"),
        cookie(appCookie(app), token)
      )
      return share || request.cookies[deviceCookie]
        ? response
        : response.pipe(cookie(deviceCookie, opaqueToken(), "365 days"))
    }
    if (action !== "session") return yield* new Unauthorized()
    return HttpServerResponse.jsonUnsafe(yield* appSession(call, request, app))
  }))
})
