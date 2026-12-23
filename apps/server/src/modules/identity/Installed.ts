/**
 * App backends authenticate independently of the human session. Both bindings must match on every request.
 * @stability unstable
 * @since 0.0.1
 */
import { Exchange, Reply } from "@envoyos/api/Installed"
import { decide, decideWith, guestGrant, touch } from "@envoyos/applications/Access"
import * as ProofKey from "@envoyos/applications/ProofKey"
import { record, requireCredential, visible } from "@envoyos/applications/Registry"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { CurrentTransaction, Database } from "@envoyos/database/Database"
import { verifyDevice } from "@envoyos/identity/access/Devices"
import { CurrentActor, RequestContext } from "@envoyos/identity/Contract"
import { ownerOf } from "@envoyos/identity/passkeys/Owner"
import { sessions } from "@envoyos/identity/Schema"
import { beginFlow, exchange, freshWindow, proof, resolve } from "@envoyos/identity/Sessions"
import { requiredCapability } from "@envoyos/sdk/Capability"
import { Forbidden, Invalid, Unauthorized } from "@envoyos/sdk/Errors"
import { Decision, Protocol, protocol, Unsupported } from "@envoyos/sdk/Installation"
import { eq } from "drizzle-orm"
import { Effect, Schema, Stream } from "effect"
import * as ByteSize from "effect/ByteSize"
import { HttpIncomingMessage, HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import { answer, tooLarge } from "../../platform/http/Failure.ts"
import { context } from "../../platform/http/Request.ts"
import { installedEvents } from "../events/Catchup.ts"
import { installedStorageOperation as storageOperation } from "../storage/Installed.ts"
import { createIntent } from "../system/Intents.ts"
import { emitInstalled } from "../telemetry/Installed.ts"
import { installedSearch } from "../workspace/AppSearch.ts"
import { project } from "../workspace/InstalledSearch.ts"
import { installedBacklinks } from "../workspace/Links.ts"
import { AccessRevocations } from "./AccessRevocations.ts"
import { sign } from "./Decision.ts"
import { availability } from "./Discovery.ts"
import { documentOperation } from "./Documents.ts"
import { installedReferences } from "./References.ts"
import { serve } from "./Services.ts"

/**
 * Read the protocol version before the rest of an installed request. Another version gets the `Unsupported` reply
 * instead of a schema failure, so a client on an older SDK can still decode the answer.
 * @internal
 */
export const readVersioned =
  <A>(schema: Schema.Decoder<A>) => (body: unknown): Effect.Effect<A | typeof Unsupported.Type, Schema.SchemaError> =>
    Schema.is(Protocol)(body)
      ? Schema.decodeUnknownEffect(schema, { onExcessProperty: "error" })(body)
      : Effect.succeed(Unsupported.make({ supported: [protocol] }))

interface Binding {
  readonly installation: string
  readonly application: string
  readonly issuer: string
  readonly origin: string
}

type Frame =
  Binding &
  (
    | { readonly _tag: "Alive" | "Revoked"; readonly generation: number }
    | { readonly _tag: "DeviceRevoked"; readonly device: string }
  )

// Runs after the credential transaction commits, so the open stream never holds a transaction. `Alive` arrives well
// inside the 30 s socket idle timeout and tells the app the watch still stands.
const watch = Effect.fnUntraced(function*(binding: Binding) {
  const revocations = yield* AccessRevocations
  let generation = 0

  const frames = Stream.unwrap(Effect.gen(function*() {
    const changes = yield* revocations.installation(binding.installation)
    const devices = yield* revocations.devices(binding.installation)

    const streams: ReadonlyArray<Stream.Stream<Frame>> = [
      Stream.tick("20 seconds").pipe(Stream.map(() => ({ ...binding, _tag: "Alive" as const, generation }))),
      Stream.fromQueue(changes).pipe(Stream.map((next) => {
        generation = next
        return { ...binding, _tag: "Revoked" as const, generation }
      })),
      Stream.fromQueue(devices).pipe(Stream.map((device) => ({ ...binding, _tag: "DeviceRevoked" as const, device })))
    ]

    return Stream.mergeAll(streams, { concurrency: "unbounded" })
  }))

  return HttpServerResponse.stream(
    frames.pipe(Stream.map((frame) => JSON.stringify(frame) + "\n"), Stream.encodeText),
    { headers: { "cache-control": "no-store", "content-type": "application/x-ndjson" } }
  )
})

const authorize = Effect.fnUntraced(
  function*(request: typeof Exchange.Type, secret: string, origins: ServerConfig["branding"]["origins"]) {
    const tx = yield* CurrentTransaction
    const { now, traceId } = yield* RequestContext

    // Signing a decision only reads the installation, so it takes no row lock. Every other request may write.
    const client = yield* requireCredential(
      request.installation,
      secret,
      request._tag === "Authorize" ? "none" : "share"
    )
    if (
      client.id !== request.installation || client.slug !== request.application ||
      client.origin !== request.origin || request.issuer !== origins.api
    ) return yield* new Unauthorized()

    const binding = { installation: client.id, application: client.slug, issuer: request.issuer, origin: client.origin }
    const key = "installed:" + client.id + ":" + client.revision
    const callback = client.origin + "/auth/callback"

    if (request._tag === "Watch") return watch(binding)
    if (request._tag === "Verify") {
      return { ...binding, _tag: request._tag, ...yield* verifyDevice(client, request.token) }
    }

    if (request._tag === "Telemetry") {
      const { required, optional } = client.release.manifest.capabilities
      if (
        !(required.includes("telemetry.emit") || optional.includes("telemetry.emit")) ||
        !client.grants.includes("telemetry.emit")
      ) return yield* new Forbidden()

      return Effect.gen(function*() {
        const accepted = yield* Effect.forEach(
          request.measurements,
          ({ operation, ...timing }) => emitInstalled(client.id, client.slug, operation, timing)
        )
        const reply = { ...binding, _tag: request._tag, accepted: accepted.filter(Boolean).length }

        return HttpServerResponse.jsonUnsafe(reply, { headers: { "cache-control": "no-store" } })
      })
    }

    if (request._tag === "Begin") {
      const { state } = yield* beginFlow(key, callback, request.challenge)
      return { ...binding, _tag: request._tag, state, home: origins.home }
    }

    if (request._tag === "Exchange") {
      const { token, actor } = yield* exchange(
        key,
        client.origin,
        callback,
        request.state,
        request.code,
        request.verifier
      )
      const current = <A, E, R>(self: Effect.Effect<A, E, R>) => self.pipe(Effect.provideService(CurrentActor, actor))
      if (actor.kind === "guest") {
        const grant = yield* current(guestGrant(client))
        if (!grant) return yield* new Forbidden()
        yield* tx.update(sessions).set({ workspaceGrant: grant.id }).where(
          eq(sessions.digest, sha256Base64Url(token))
        )
      }
      yield* current(record(client, "login", client.revision))
      yield* current(touch(client))
      return { ...binding, _tag: request._tag, token }
    }

    const session = typeof request.token === "string" ?
      yield* resolve(request.token, key, client.origin) :
      yield* Effect.gen(function*() {
        if (
          request._tag !== "Data" || typeof request.token === "string" ||
          request.token.release !== client.release.manifest.version
        ) return yield* new Unauthorized()

        if (
          !client.grants.includes("services.background") ||
          !(request.operation === "services.background" && request.resource === "revision" &&
            request.payload === null) && ![
            "apps.call",
            "storage.objects.reserve",
            "storage.objects.write",
            "storage.objects.publish",
            "storage.objects.read",
            "storage.objects.list",
            "storage.objects.handoff",
            "storage.objects.adopt",
            "storage.objects.delete",
            "intelligence.use",
            "notifications.send",
            "notifications.preferences",
            "telegram.commands"
          ].includes(request.operation)
        ) return yield* new Forbidden()

        const principal = yield* ownerOf(tx, request.token.backend)
        if (!principal) return yield* new Unauthorized()

        return { actor: { id: principal, kind: "owner" as const, fresh: false } }
      })
    if (!session) return yield* new Unauthorized()
    const current = <A, E, R>(self: Effect.Effect<A, E, R>) =>
      self.pipe(Effect.provideService(CurrentActor, session.actor))
    const grant = yield* current(guestGrant(client))
    if (session.actor.kind === "guest") {
      if (!grant) return yield* new Forbidden()

      // A session bound to an earlier grant is stale, so the app signs the guest in again.
      if (!("workspaceGrant" in session) || grant.id !== session.workspaceGrant) return yield* new Unauthorized()
    }
    if (request._tag === "Authorize") {
      if (!("verified" in session)) return yield* new Unauthorized()

      // A decision never outlives 15 s, the guest grant, the session or the five-minute fresh window.
      const ttl = Math.min(
        15000,
        session.expires - now,
        ...(grant ? [grant.expires - now] : []),
        ...(session.actor.fresh ? [session.verified + freshWindow - now] : [])
      )
      if (ttl <= 0) return yield* new Unauthorized()

      const { required, optional } = client.release.manifest.capabilities
      const operations = [...new Set([...required, ...optional])].sort().filter((operation) =>
        decideWith(client, session.actor, grant, { operation, resource: "session" }, now).decision === "allow"
      )
      const decision = yield* Schema.decodeUnknownEffect(Decision)({
        ...binding,
        token: sha256Base64Url(request.token),
        actor: session.actor,
        ...(grant ? { grant } : {}),
        csrf: proof(request.token, key),
        revision: client.revision,
        name: visible(client).name,
        ...(client.release.manifest.icon ? { icon: client.release.manifest.icon } : {}),
        operations,
        issued: now,
        ttl
      })

      // Every enrollment seals a proof key, so one that is missing or does not open is a server fault.
      const signing = yield* ProofKey.open(client).pipe(Effect.orDie)

      return { ...binding, _tag: request._tag, ...sign(signing, decision) }
    }

    if (request._tag === "Discover") {
      const state = yield* current(availability(client, request.operation, request.resource))
      return { ...binding, _tag: request._tag, availability: state }
    }

    // An app's own references resolve without the grant, so this operation decides its grant itself. The providers
    // are asked after the transaction commits.
    if (request.operation === "references.resolve") {
      const resolve = yield* current(installedReferences(client, request.payload))

      return Effect.gen(function*() {
        const value = yield* resolve
        const reply = yield* Schema.decodeUnknownEffect(Reply)({ ...binding, _tag: request._tag, allowed: true, value })

        return HttpServerResponse.jsonUnsafe(reply, { headers: { "cache-control": "no-store" } })
      })
    }

    const { decision } = yield* current(decide(client, {
      operation: requiredCapability(request.operation),
      resource: request.resource
    }))
    if (
      decision !== "allow" && request.operation === "intelligence.use" &&
      Schema.is(Schema.Struct({ action: Schema.Literal("stream") }))(request.payload)
    ) return yield* new Forbidden()
    if (decision !== "allow") return { ...binding, _tag: request._tag, allowed: false, value: null }
    if (request.operation === "services.background") {
      if (typeof request.token === "string") return yield* new Forbidden()
      return { ...binding, _tag: request._tag, allowed: true, value: client.revision }
    }
    if (
      [
        "apps.call",
        "events.publish",
        "jobs.run",
        "notifications.send",
        "notifications.preferences",
        "telegram.commands",
        "intelligence.use",
        "agents.run",
        "connections.list",
        "connections.execute"
      ].includes(request.operation)
    ) {
      if (session.actor.kind !== "owner") return yield* new Forbidden()

      const principal = { owner: session.actor.id, apps: [client.id], fresh: false, trace: traceId }
      return serve(principal, client, request.issuer, request.operation, request.resource, request.payload)
    }

    const value = request.operation === "sharing.documents"
      ? yield* current(documentOperation(client, request.resource, request.payload, origins.share))
      : request.operation === "search.index"
      ? yield* current(project(client, request.resource, request.payload))
      : request.operation === "search.query"
      ? yield* current(installedSearch(client, request.resource, request.payload))
      : request.operation === "links.read"
      ? yield* current(installedBacklinks(client, request.resource, request.payload))
      : request.operation === "intents.create"
      ? yield* current(createIntent(client, request.resource, request.payload, origins.home))
      : request.operation === "events.read"
      ? yield* current(installedEvents(client, request.resource, request.payload))
      : request.operation.startsWith("storage.")
      ? yield* current(storageOperation(client, request.operation, request.resource, request.payload))
      : yield* new Invalid({ field: "operation" })
    if (Effect.isEffect(value)) {
      return Effect.gen(function*() {
        const receipt = yield* value
        const reply = yield* Schema.decodeUnknownEffect(Reply)({
          ...binding,
          _tag: request._tag,
          allowed: true,
          value: receipt
        })

        return HttpServerResponse.jsonUnsafe(reply, { headers: { "cache-control": "no-store" } })
      })
    }

    return { ...binding, _tag: request._tag, allowed: true, value }
  }
)

/**
 * Accept only authenticated backend POSTs on the configured issuer. No browser cookies or redirects.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const installedRoutes = (config: Pick<ServerConfig, "branding">) =>
  HttpRouter.add(
    "POST",
    "/installed/session",
    Effect.gen(function*() {
      const request = yield* HttpServerRequest.HttpServerRequest
      const { origins } = config.branding
      const secret = /^Bearer ([\w.-]{32,256})$/.exec(request.headers.authorization ?? "")?.[1]
      if (
        !secret || "https://" + request.headers.host !== origins.api || request.headers.origin !== undefined ||
        request.headers.cookie !== undefined || request.headers["content-type"]?.split(";")[0] !== "application/json"
      ) return yield* new Unauthorized()

      const input = yield* request.json.pipe(
        Effect.provideService(HttpIncomingMessage.MaxBodySize, ByteSize.bytes(8388608)),
        Effect.flatMap(readVersioned(Exchange)),
        Effect.mapError((error) => tooLarge(error) ?? new Invalid())
      )
      if (input._tag === "Unsupported") {
        return HttpServerResponse.jsonUnsafe(input, { headers: { "cache-control": "no-store" } })
      }

      const db = yield* Database
      const result = yield* db.transaction((tx) => Effect.gen(function*() {
        const inRequest = yield* context(tx, request, [])
        const response = yield* inRequest(authorize(input, secret, origins))
        if (Effect.isEffect(response)) return response

        const reply = yield* Schema.decodeUnknownEffect(Reply)(response)
        return Effect.succeed(HttpServerResponse.jsonUnsafe(reply, { headers: { "cache-control": "no-store" } }))
      }))
      return yield* result
    }).pipe(answer)
  )
