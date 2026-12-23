/**
 * Test doubles for independently hosted apps: an installed session value with branded ids, and a fake issuer that
 * answers `installed()` with decisions signed the way Core signs them. No network access.
 * @stability unstable
 * @since 0.0.1
 */
import { AccessDenied } from "@envoyos/sdk/Access"
import type { Availability } from "@envoyos/sdk/Capability"
import { BrowserSession, decisionDomain, Exchange, proofKeyDomain, protocol } from "@envoyos/sdk/Installation"
import { Clock, Effect, Schema } from "effect"
import { HttpClient, HttpClientResponse } from "effect/http"

/**
 * Who a session or a decision belongs to, what it may do and how the app shows it. Omitted fields default to a fresh
 * owner id, `"csrf"`, `"Test app"` and revision 1.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Grantee {
  readonly actor?: { readonly id?: string; readonly kind?: "owner" | "guest"; readonly fresh?: boolean }
  /** The capabilities the owner granted, such as `"storage.objects.read"`. */
  readonly operations: ReadonlyArray<string>
  readonly csrf?: string
  readonly name?: string
  readonly revision?: number
  readonly grant?: typeof BrowserSession.Type.grant
}

/**
 * One `Data` call an app made through its session: the operation, the resource and the payload, and who made it.
 * `backend` is set for a background session from `installed().background`, `actor` for a browser session.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface DataCall {
  readonly operation: string
  readonly resource: string
  readonly payload: Schema.Json
  readonly actor?: string
  readonly backend?: string
}

/**
 * Answers a granted `Data` call. Failing with `AccessDenied` refuses it, as Core does for a revoked resource.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type DataHandler = (call: DataCall) => Effect.Effect<Schema.Json, AccessDenied>

const decodeSession = Schema.decodeUnknownEffect(BrowserSession)

const fields = (installation: string, grantee: Grantee, actor: string) => ({
  installation,
  actor: {
    id: grantee.actor?.id ?? actor,
    kind: grantee.actor?.kind ?? "owner",
    fresh: grantee.actor?.fresh ?? false
  },
  csrf: grantee.csrf ?? "csrf",
  revision: grantee.revision ?? 1,
  name: grantee.name ?? "Test app",
  ...(grantee.grant ? { grant: grantee.grant } : {})
})

/**
 * Builds the value an app's routes read as `InstalledSession`, with branded ids, for route tests that skip the
 * sign-in. Provide it with `Layer.succeed(InstalledSession, yield* session(...))` from `@envoyos/runtime/Installed`.
 * `check` allows exactly the granted operations. `invoke` refuses an ungranted operation with `AccessDenied` and
 * passes a granted one to `data`, which refuses everything when omitted. Fails with a `SchemaError` when an id is not a
 * UUID or a field breaks the session schema.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const session = Effect.fnUntraced(function*(
  options: Grantee & { readonly installation: string; readonly data?: DataHandler }
) {
  const browser = yield* decodeSession(fields(options.installation, options, crypto.randomUUID()))
  const granted = (operation: string) => options.operations.includes(operation)

  return {
    ...browser,
    check: (operation: string, _resource: string) =>
      Effect.succeed(
        granted(operation)
          ? { decision: "allow", reason: "Current grants cover this action", source: "decision" } as const
          : { decision: "deny", reason: "Not granted", source: "decision" } as const
      ),
    invoke: (operation: string, resource: string, payload: Schema.Json) =>
      granted(operation) && options.data
        ? options.data({ operation, resource, payload, actor: browser.actor.id })
        : Effect.fail(new AccessDenied())
  }
})

const encoder = new TextEncoder()

const base64url = (bytes: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")

const hmac = Effect.fnUntraced(function*(key: string, message: string) {
  const imported = yield* Effect.promise(() =>
    crypto.subtle.importKey("raw", encoder.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"])
  )
  return base64url(yield* Effect.promise(() => crypto.subtle.sign("HMAC", imported, encoder.encode(message))))
})

const sha256 = (value: string) =>
  Effect.promise(() => crypto.subtle.digest("SHA-256", encoder.encode(value))).pipe(Effect.map(base64url))

const decodeExchange = Schema.decodeUnknownEffect(Schema.fromJsonString(Exchange))

/**
 * A fake issuer for `installed()`: provide it as the `HttpClient` together with the matching `ENVOYOS_*` settings.
 * `decision` maps a browser session token (the `__Host-installed` cookie) to its grantee, or `undefined` for a token
 * Core does not know. `Authorize` answers with a decision signed under the proof key of `credential`, so
 * `installed()` verifies it as it verifies Core's. `Data` refuses an unknown token and an ungranted operation, and
 * passes the rest, and every background call, to `data`. `Discover` reports `Available` for granted operations and
 * `Denied` otherwise. The watch stays open and silent, and telemetry is accepted. A request without the credential,
 * for another installation or with any other exchange is refused.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const issuer = (options: {
  readonly issuer: string
  readonly origin: string
  readonly installation: string
  readonly application: string
  readonly credential: string
  readonly decision: (token: string) => Grantee | undefined
  readonly data?: DataHandler
  /** Seconds a decision stays valid, at most 15. Defaults to 15. */
  readonly ttl?: number
}): HttpClient.HttpClient => {
  const binding = {
    installation: options.installation,
    application: options.application,
    issuer: options.issuer,
    origin: options.origin
  }
  // A token keeps its default actor across decisions, because `installed()` ends a session whose actor changes.
  const actors = new Map<string, string>()
  const actorOf = (token: string) => {
    const known = actors.get(token)
    if (known) return known

    const id = crypto.randomUUID()
    actors.set(token, id)
    return id
  }

  const answer = Effect.fnUntraced(function*(body: string): Effect.fn.Return<Response> {
    const decoded = yield* Effect.result(decodeExchange(body))
    if (decoded._tag === "Failure") return Response.json({ _tag: "Malformed", requestId: "test" }, { status: 400 })

    const input = decoded.success
    if (
      input.protocol !== protocol || input.installation !== binding.installation ||
      input.application !== binding.application || input.issuer !== binding.issuer || input.origin !== binding.origin
    ) return Response.json({ _tag: "Forbidden", requestId: "test" }, { status: 403 })

    const reply = (output: object) => Response.json({ ...binding, _tag: input._tag, ...output })

    if (input._tag === "Watch") return yield* Effect.never
    if (input._tag === "Telemetry") return reply({ accepted: input.measurements.length })
    if (input._tag !== "Authorize" && input._tag !== "Data" && input._tag !== "Discover") {
      return Response.json({ _tag: "Missing", requestId: "test" }, { status: 404 })
    }

    const run = Effect.fnUntraced(function*(call: DataCall) {
      if (!options.data) return reply({ allowed: false, value: null })

      const value = yield* Effect.option(options.data(call))
      return reply(value._tag === "Some" ? { allowed: true, value: value.value } : { allowed: false, value: null })
    })

    // Core verifies a background caller's owner and release itself, so the fake passes every such call on.
    if (input._tag === "Data" && typeof input.token !== "string") {
      const { operation, resource, payload } = input
      return yield* run({ operation, resource, payload, backend: input.token.backend })
    }

    const token = input.token
    const grantee = typeof token === "string" ? options.decision(token) : undefined
    if (typeof token !== "string" || !grantee) {
      return Response.json({ _tag: "Unauthorized", requestId: "test" }, { status: 401 })
    }
    const session = fields(binding.installation, grantee, actorOf(token))

    if (input._tag === "Discover") {
      const availability: Availability = grantee.operations.includes(input.operation)
        ? { _tag: "Available" }
        : { _tag: "Denied" }
      return reply({ availability })
    }

    if (input._tag === "Data") {
      if (!grantee.operations.includes(input.operation)) return reply({ allowed: false, value: null })

      const { operation, resource, payload } = input
      return yield* run({ operation, resource, payload, actor: session.actor.id })
    }

    // `installed()` checks the decision against the digest of the token it sent, and the proof over the exact text.
    const decision = JSON.stringify({
      ...session,
      ...binding,
      token: yield* sha256(token),
      operations: grantee.operations,
      issued: yield* Clock.currentTimeMillis,
      ttl: (options.ttl ?? 15) * 1000
    })
    const key = yield* hmac(options.credential, proofKeyDomain)

    return reply({ body: decision, proof: yield* hmac(key, decisionDomain + decision) })
  })

  return HttpClient.make((request) =>
    Effect.gen(function*() {
      const authorized = request.headers.authorization === "Bearer " + options.credential
      const path = new URL(request.url).pathname
      const body = request.body._tag === "Uint8Array" ? new TextDecoder().decode(request.body.body) : ""
      const response = authorized && path === "/installed/session"
        ? yield* answer(body)
        : Response.json({ _tag: "Unauthorized", requestId: "test" }, { status: 401 })

      return HttpClientResponse.fromWeb(request, response)
    })
  )
}
