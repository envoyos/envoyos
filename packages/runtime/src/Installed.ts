/**
 * Server-only authorization for independently hosted applications. Signed decisions are cached for up to 15 seconds
 * and revoked by push from Core.
 * @stability unstable
 * @since 0.0.1
 */
import { AccessDenied } from "@envoyos/sdk/Access"
import { Discovery, requiredCapability } from "@envoyos/sdk/Capability"
import type { DeviceId, PrincipalId } from "@envoyos/sdk/Identifiers"
import { type BrowserSession, type Decision, Exchange, protocol, Reply } from "@envoyos/sdk/Installation"
import type { Manifest } from "@envoyos/sdk/Manifest"
import type { Measured } from "@envoyos/sdk/Telemetry"
import {
  Cache,
  Clock,
  Context,
  Duration,
  Effect,
  Exit,
  Layer,
  Metric,
  PubSub,
  Queue,
  Schedule,
  Schema,
  type Scope,
  Stream
} from "effect"
import { HttpBody, type HttpClientError, HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { createHash, randomBytes } from "node:crypto"

import { proofKey } from "./CoreProof.ts"
import { verify } from "./Decision.ts"
import { installationConfig, issuerClient } from "./Installation.ts"
import {
  failureStatus,
  IssuerUnavailable,
  readFailure,
  readSignals,
  readStream,
  type Refusal,
  sessionFailure
} from "./ServiceResponse.ts"

export { failureStatus, IssuerUnavailable, type Refusal }

/**
 * The answer of {@link InstalledSession} `check`. Installed apps only ever see `allow` or `deny`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Check {
  readonly decision: "allow" | "deny"
  readonly reason: string
  readonly source: string
}

/**
 * The authenticated request and a local operation check bound to that request's app token. `check` reads the
 * current signed decision, which Core issues for at most 15 seconds and revokes by push, so a long-running request sees
 * a revocation. Authorize only on an explicit allow. Repeat the check before each privileged operation.
 * `revocations` delivers each revocation Core pushes to this process, until the scope closes. `report` queues one
 * measurement for the process's telemetry buffer and never waits for Core. Sessions built outside `installed` may omit
 * either.
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class InstalledSession extends Context.Service<
  InstalledSession,
  typeof BrowserSession.Type & {
    readonly stream?: (
      role: string,
      payload: Schema.Json
    ) => Stream.Stream<Schema.Json, AccessDenied | IssuerUnavailable | Refusal>
    readonly invoke: (
      operation: string,
      resource: string,
      payload: Schema.Json
    ) => Effect.Effect<Schema.Json, AccessDenied | IssuerUnavailable | Refusal>
    readonly check: (
      operation: string,
      resource: string
    ) => Effect.Effect<Check, AccessDenied | IssuerUnavailable | Refusal>
    readonly revocations?: Effect.Effect<PubSub.Subscription<number>, never, Scope.Scope>
    readonly report?: (measurement: typeof Measured.Type) => Effect.Effect<void>
  }
>()("@envoyos/runtime/InstalledSession") {}

/**
 * What the process's one watch to Core reports. `Reset` marks each start and end of the watch, when a frame may have
 * been missed. `Revoked` reports changed grants, guests or sessions, and `DeviceRevoked` a revoked or rotated paired
 * device.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Signal =
  | { readonly _tag: "Reset" }
  | { readonly _tag: "Revoked" }
  | { readonly _tag: "DeviceRevoked"; readonly device: DeviceId }

const cookie = (name: string, value: string, maxAge: "5 minutes" | "7 days" | "400 days" | 0) =>
  HttpServerResponse.setCookieUnsafe(name, value, { path: "/", secure: true, httpOnly: true, sameSite: "lax", maxAge })

const privateResponse = HttpServerResponse.setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" })
const failure = (error: AccessDenied | IssuerUnavailable | Refusal) =>
  HttpServerResponse.empty({ status: failureStatus(error) }).pipe(privateResponse)

/**
 * Acquire once with FetchHttpClient.layer. Mount routes next to the API and provide protect to private routes.
 * Guests require explicit opt-in and an active invitation. Keep app credentials outside the browser. `signals`
 * subscribes to the process's one watch to Core, so `Devices.make` needs no watch of its own.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const installed = Effect.fn("App.installed")(function*(manifest: Manifest, options?: { allowGuests?: boolean }) {
  const clock = yield* Clock.Clock
  const { issuer, origin, installation, credential } = yield* installationConfig
  const post = yield* issuerClient(issuer, credential)
  const binding = { issuer, origin, installation, application: manifest.id, protocol }
  const apex = issuer.replace("https://api.", "https://")
  const home = issuer.replace("https://api.", "https://home.")
  const request = Effect.fnUntraced(
    function*(input: typeof Exchange.Type) {
      if (!Schema.is(Exchange)(input)) return yield* new AccessDenied()
      const response = yield* post("session", input).pipe(
        Effect.mapError(() => new IssuerUnavailable())
      )
      if (response.status !== 200) return yield* Effect.fail(sessionFailure(yield* readFailure(response)))
      const result = yield* response.json.pipe(
        Effect.flatMap(Schema.decodeUnknownEffect(Reply)),
        Effect.mapError(() => new IssuerUnavailable())
      )
      if (result._tag === "Unsupported") {
        yield* Effect.logWarning("The issuer does not support this installed protocol", {
          protocol,
          supported: result.supported
        })
        return yield* new IssuerUnavailable()
      }
      if (
        result.installation !== installation || result.origin !== origin || result.issuer !== issuer ||
        result.application !== manifest.id || result._tag !== input._tag
      ) return yield* new IssuerUnavailable()
      return result
    },
    (effect, input) =>
      effect.pipe(
        Effect.timeout(
          input._tag === "Data" &&
            [
              "apps.call",
              "storage.objects.publish",
              "storage.processing.run",
              "intelligence.use",
              "connections.execute",
              "agents.run"
            ].includes(input.operation)
            ? "3 minutes"
            : "5 seconds"
        ),
        Effect.catchTag("TimeoutError", () => Effect.fail(new IssuerUnavailable()))
      )
  )

  const browser = Effect.gen(function*() {
    const req = yield* HttpServerRequest.HttpServerRequest
    if (
      "https://" + req.headers.host !== origin || req.headers.authorization !== undefined ||
      (req.headers.origin !== undefined && req.headers.origin !== origin)
    ) return yield* new AccessDenied()
    return req
  })

  const login = Effect.gen(function*() {
    yield* browser
    const verifier = randomBytes(32).toString("base64url")
    const challenge = createHash("sha256").update(verifier).digest("base64url")
    const result = yield* request({ ...binding, _tag: "Begin", challenge })
    if (result._tag !== "Begin" || (result.home !== apex && result.home !== home)) return yield* new IssuerUnavailable()
    return HttpServerResponse.redirect(result.home + "/auth/authorize?state=" + result.state).pipe(
      cookie("__Host-flow", result.state + "." + verifier, "5 minutes"),
      privateResponse
    )
  })

  const callback = Effect.gen(function*() {
    const req = yield* browser
    const query = new URL(req.url, origin).searchParams
    const [state, verifier, extra] = (req.cookies["__Host-flow"] ?? "").split(".")
    if (!state || !verifier || extra !== undefined || state !== query.get("state") || query.size !== 2) {
      return yield* new AccessDenied()
    }
    const result = yield* request({ ...binding, _tag: "Exchange", state, code: query.get("code") ?? "", verifier })
    if (result._tag !== "Exchange") return yield* new IssuerUnavailable()
    return HttpServerResponse.redirect(manifest.surfaces?.includes("web") ? "/" : "/auth/session").pipe(
      cookie("__Host-flow", "", 0),
      cookie("__Host-installed", result.token, "7 days"),
      privateResponse
    )
  })

  const operations = (token: string | { backend: string; release: string }) => {
    const invoke = Effect.fnUntraced(function*(operation: string, resource: string, payload: Schema.Json) {
      const { required, optional } = manifest.capabilities
      const capability = requiredCapability(operation)
      if (!required.includes(capability) && !optional.includes(capability)) return yield* new AccessDenied()
      const result = yield* request({ ...binding, _tag: "Data", token, operation, resource, payload })
      if (result._tag !== "Data") return yield* new IssuerUnavailable()
      if (!result.allowed) return yield* new AccessDenied()
      return result.value
    })
    const stream = (resource: string, payload: Schema.Json) => Stream.unwrap(Effect.gen(function*() {
      const operation = "intelligence.use"
      const { required, optional } = manifest.capabilities
      if (!required.includes(operation) && !optional.includes(operation)) return yield* new AccessDenied()

      const input = { ...binding, _tag: "Data" as const, token, operation, resource, payload }
      const response = yield* post("session", input).pipe(
        Effect.timeout("3 minutes"),
        Effect.mapError(() => new IssuerUnavailable())
      )
      if (response.status !== 200) return yield* Effect.fail(sessionFailure(yield* readFailure(response)))

      return readStream(response, binding)
    }))

    return { invoke, stream }
  }

  // The issuer requires an explicit background grant and verifies the owner and release on every call.
  const background = (id: PrincipalId) => InstalledSession.of({
    installation,
    name: manifest.name,
    revision: 0,
    actor: { kind: "owner", id, fresh: false },
    csrf: "",
    check: () => Effect.fail(new AccessDenied()),
    revocations: PubSub.subscribe(revocations),
    report,
    ...operations({ backend: id, release: manifest.version })
  })

  // One bounded buffer per process. A Core outage drops measurements and never delays a response.
  const { required, optional } = manifest.capabilities
  const reports = required.includes("telemetry.emit") || optional.includes("telemetry.emit")
  const dropped = Metric.counter("application_telemetry_dropped_total", { incremental: true })
  const buffer = yield* Queue.dropping<typeof Measured.Type>(512)
  const report = (measurement: typeof Measured.Type) =>
    !reports || Queue.offerUnsafe(buffer, measurement) ? Effect.void : Metric.update(dropped, 1)

  if (reports) {
    yield* Effect.gen(function*() {
      const first = yield* Queue.takeBetween(buffer, 1, 64)

      // Gather a short burst into one call.
      yield* Effect.sleep("1 second")

      const rest = yield* Queue.takeBetween(buffer, 0, 64 - first.length)
      const measurements = [...first, ...rest]

      yield* post("session", { ...binding, _tag: "Telemetry", measurements }).pipe(
        Effect.flatMap((response): Effect.Effect<string, HttpClientError.HttpClientError | IssuerUnavailable> =>
          response.status === 200 ? response.text : Effect.fail(new IssuerUnavailable())
        ),
        Effect.timeout("5 seconds"),
        Effect.catch(() => Metric.update(dropped, measurements.length))
      )
    }).pipe(Effect.forever, Effect.forkScoped)
  }

  const key = proofKey(credential)
  const authorize = Effect.fnUntraced(function*(token: string) {
    const reply = yield* request({ ...binding, _tag: "Authorize", token })
    if (reply._tag !== "Authorize") return yield* new IssuerUnavailable()

    const digest = createHash("sha256").update(token).digest("base64url")
    const decision = yield* verify(key, binding, digest, reply)

    return { decision, received: yield* Clock.currentTimeMillis }
  })

  // Concurrent reads of one token share one Authorize call. A failure is never cached: a refusal must not outlive a
  // new sign-in, and an outage must not outlive the outage.
  const decisions = yield* Cache.makeWith(authorize, {
    capacity: 4096,
    timeToLive: (exit) => Exit.isSuccess(exit) ? Duration.millis(exit.value.decision.ttl) : Duration.zero
  })
  const revocations = yield* PubSub.sliding<number>(1)
  const signals = yield* PubSub.sliding<Signal>(64)
  const reset = Cache.invalidateAll(decisions).pipe(Effect.andThen(PubSub.publish(signals, { _tag: "Reset" })))

  // One watch per process. Core pushes `Revoked` when grants, guests or sessions of this installation change. A frame
  // may have been missed whenever the watch is down, so every start and end of a watch drops every decision.
  yield* Effect.gen(function*() {
    yield* reset

    const response = yield* post("session", { ...binding, _tag: "Watch" }).pipe(
      Effect.mapError(() => new IssuerUnavailable())
    )
    if (response.status !== 200) return yield* Effect.fail(sessionFailure(yield* readFailure(response)))

    yield* readSignals(response, binding).pipe(
      Stream.runForEach((frame) =>
        frame._tag === "Revoked"
          ? Cache.invalidateAll(decisions).pipe(
            Effect.andThen(PubSub.publish(revocations, frame.generation)),
            Effect.andThen(PubSub.publish(signals, { _tag: "Revoked" }))
          )
          : frame._tag === "DeviceRevoked"
          ? PubSub.publish(signals, { _tag: "DeviceRevoked", device: frame.device })
          : Effect.void
      )
    )

    return yield* new IssuerUnavailable()
  }).pipe(
    Effect.ensuring(reset),
    Effect.retry(Schedule.min([Schedule.exponential("1 second"), Schedule.spaced("30 seconds")])),
    Effect.forkScoped
  )

  // Expiry follows the clock `installed` was built with, not the clock of the server fiber that serves the request.
  const lookup = (token: string) => Cache.get(decisions, token).pipe(Effect.provideService(Clock.Clock, clock))

  const same = (left: typeof Decision.Type, right: typeof Decision.Type) =>
    left.actor.id === right.actor.id && left.actor.kind === right.actor.kind &&
    left.grant?.id === right.grant?.id && left.grant?.revision === right.grant?.revision

  // Completes when a stream must end: the actor, the grant or its revision changed, or the decision cannot be renewed.
  const revalidate = Effect.fnUntraced(
    function*(token: string, initial: Effect.Success<ReturnType<typeof authorize>>) {
      const changes = yield* PubSub.subscribe(revocations)
      let current = initial

      while (true) {
        const remaining = current.received + current.decision.ttl - (yield* Clock.currentTimeMillis)

        yield* Effect.raceFirst(PubSub.take(changes), Effect.sleep(Math.max(0, remaining)))

        const next = yield* Effect.result(lookup(token))
        if (next._tag === "Failure" || !same(initial.decision, next.success.decision)) return

        current = next.success
      }
    },
    Effect.scoped,
    Effect.provideService(Clock.Clock, clock)
  )

  const authenticate = Effect.gen(function*() {
    const req = yield* browser
    const token = req.cookies["__Host-installed"]
    if (!token) return yield* new AccessDenied()

    const initial = yield* lookup(token)
    const { actor, csrf, revision, name, icon, grant } = initial.decision
    const safe = req.method === "GET" || req.method === "HEAD"
    if (!safe && (req.headers.origin !== origin || req.headers["x-csrf"] !== csrf)) return yield* new AccessDenied()

    const check = Effect.fnUntraced(function*(operation: string, _resource: string) {
      const { required, optional } = manifest.capabilities
      if (!required.includes(operation) && !optional.includes(operation)) return yield* new AccessDenied()

      const { decision } = yield* lookup(token)
      if (!same(initial.decision, decision)) return yield* new AccessDenied()

      return decision.operations.includes(operation)
        ? { decision: "allow", reason: "Current grants cover this action", source: "decision" } as const
        : { decision: "deny", reason: "Not granted", source: "decision" } as const
    })
    const discovery = Discovery.of({
      lookup: (operation, resource) =>
        request({ ...binding, _tag: "Discover", operation, token, ...(resource !== undefined ? { resource } : {}) })
          .pipe(
            Effect.map((reply) => reply._tag === "Discover" ? reply.availability : { _tag: "Unavailable" } as const),
            // The app sees only an availability. The log keeps the refusal or the outage behind it.
            Effect.tapCause((cause) =>
              Effect.logWarning("Capability discovery failed", cause).pipe(
                Effect.annotateLogs({ reason: "Discovery", operation })
              )
            ),
            Effect.catch((error) =>
              Effect.succeed(
                error instanceof IssuerUnavailable ? { _tag: "Unavailable" } as const : { _tag: "Denied" } as const
              )
            )
          )
    })
    const { invoke, stream } = operations(token)

    return {
      actor,
      ...(grant ? { grant } : {}),
      csrf,
      revision,
      name,
      ...(icon ? { icon } : {}),
      check,
      revocations: PubSub.subscribe(revocations),
      report,
      revoked: revalidate(token, initial),
      installation,
      discovery,
      invoke,
      stream
    }
  })

  const middleware = (
    sessionRoute: boolean,
    scope?: (
      request: HttpServerRequest.HttpServerRequest,
      actor: typeof BrowserSession.Type.actor
    ) => { operation: string; resource: string } | undefined
  ) =>
    HttpRouter.middleware<{ provides: InstalledSession | Discovery }>()((route) => Effect.gen(function*() {
      const current = yield* Effect.result(authenticate)
      if (current._tag === "Failure") return failure(current.failure)
      const { actor, grant } = current.success
      if (
        actor.kind === "guest" && (!options?.allowGuests || !manifest.access || !grant || (!sessionRoute && !scope) ||
          grant.expires <= (yield* Clock.currentTimeMillis) ||
          (grant.tester && !manifest.access.tester) || grant.tester !== grant.workspace.startsWith("test-") ||
          (grant.tester && grant.workspace !== "test-" + grant.id) ||
          !grant.actions.length || grant.actions.some((action) => !manifest.access?.actions.includes(action)))
      ) {
        return HttpServerResponse.empty({ status: 403 }).pipe(privateResponse)
      }
      if (scope) {
        const action = scope(yield* HttpServerRequest.HttpServerRequest, current.success.actor)
        if (!action || (actor.kind === "guest" && !grant?.actions.includes(action.operation))) {
          return HttpServerResponse.empty({ status: 403 }).pipe(privateResponse)
        }
        const result = yield* Effect.result(current.success.check(action.operation, action.resource))
        if (result._tag === "Failure") return failure(result.failure)
        if (result.success.decision !== "allow") return HttpServerResponse.empty({ status: 403 }).pipe(privateResponse)
      }
      const response = yield* route.pipe(
        Effect.provideService(InstalledSession, current.success),
        Effect.provideService(Discovery, current.success.discovery),
        Effect.map(privateResponse)
      )
      const { body } = response
      if (body._tag !== "Stream") return response
      const stream = body.stream.pipe(Stream.interruptWhen(current.success.revoked))
      return HttpServerResponse.setBody(response, HttpBody.stream(stream, body.contentType, body.contentLength))
    })).layer

  const protectWith = (scope: NonNullable<Parameters<typeof middleware>[1]>) => middleware(false, scope)
  const protect = middleware(false)
  // oxlint-disable-next-line envoyos/no-call-provide -- `installed` runs once per app process and assembles its router.
  const session = Layer.provide(
    HttpRouter.add(
      "GET",
      "/auth/session",
      Effect.gen(function*() {
        const { actor, csrf, revision, name, icon, grant } = yield* InstalledSession
        const { cookies } = yield* HttpServerRequest.HttpServerRequest
        const token = cookies["__Host-installed"]
        const response = HttpServerResponse.jsonUnsafe({
          actor,
          csrf,
          revision,
          name,
          icon,
          installation,
          ...(grant ? { grant } : {})
        })

        // The owner's session renews with use, so the cookie gets the longest age browsers accept. Core still decides
        // when the session ends.
        return token && actor.kind === "owner" ? cookie("__Host-installed", token, "400 days")(response) : response
      })
    ),
    middleware(true)
  )

  const routes = Layer.mergeAll(
    HttpRouter.add(
      "GET",
      "/auth/login",
      Effect.match(login, { onFailure: failure, onSuccess: (response) => response })
    ),
    HttpRouter.add(
      "GET",
      "/auth/callback",
      Effect.match(callback, { onFailure: failure, onSuccess: (response) => response })
    ),
    session
  )
  // Mixed authentication routes must never mistake a guest for the owner, even in a guest-enabled app.
  const owner = authenticate.pipe(
    Effect.filterOrFail((session) => session.actor.kind === "owner", () => new AccessDenied())
  )

  return { routes, protect, protectWith, owner, background, signals: PubSub.subscribe(signals) }
})
