/**
 * Server-only checks of the clients an installed app pairs through Core, such as a browser extension, a mobile app or
 * a sync client. Answers are cached for up to 15 seconds and dropped when Core pushes a revocation.
 * @stability unstable
 * @since 0.0.1
 */
import { AccessDenied } from "@envoyos/sdk/Access"
import type { Verified } from "@envoyos/sdk/Devices"
import type { DeviceId } from "@envoyos/sdk/Identifiers"
import { Exchange, protocol, Reply } from "@envoyos/sdk/Installation"
import type { Manifest } from "@envoyos/sdk/Manifest"
import { Cache, Clock, Context, Duration, Effect, Exit, Layer, PubSub, Schema, type Scope } from "effect"

import { installationConfig, issuerClient } from "./Installation.ts"
import type { Signal } from "./Installed.ts"
import { IssuerUnavailable, readFailure, sessionFailure } from "./ServiceResponse.ts"

/**
 * Checks paired device tokens for this installation. `verify` answers the device, its owner, the scopes it holds and
 * when its token expires, or fails with `AccessDenied` for a token Core does not accept from this app. An answer is
 * reused for at most 15 seconds and never past the token's expiry. `revoked` delivers each device Core reports
 * revoked or rotated, until the scope closes. A missed report only delays the end of a cached answer to its 15
 * seconds.
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Devices extends Context.Service<Devices, {
  readonly verify: (token: string) => Effect.Effect<typeof Verified.Type, AccessDenied | IssuerUnavailable>
  readonly revoked: Effect.Effect<PubSub.Subscription<DeviceId>, never, Scope.Scope>
}>()("@envoyos/runtime/Devices") {}

/**
 * Builds {@link Devices} for `manifest`. `signals` is the `signals` of `installed`, so the process keeps one watch to
 * Core. An app that does not declare `devices.pair` gets `AccessDenied` for every token without a call to Core.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const make = Effect.fn("Devices.make")(function*(
  manifest: Pick<Manifest, "id" | "capabilities">,
  signals: Effect.Effect<PubSub.Subscription<Signal>, never, Scope.Scope>
) {
  const clock = yield* Clock.Clock
  const { issuer, origin, installation, credential } = yield* installationConfig
  const post = yield* issuerClient(issuer, credential)
  const binding = { issuer, origin, installation, application: manifest.id, protocol }
  const { required, optional } = manifest.capabilities
  const pairs = required.includes("devices.pair") || optional.includes("devices.pair")

  const lookup = Effect.fnUntraced(function*(token: string) {
    const input = { ...binding, _tag: "Verify" as const, token }
    if (!pairs || !Schema.is(Exchange)(input)) return yield* new AccessDenied()

    const response = yield* post("session", input).pipe(
      Effect.timeout("5 seconds"),
      Effect.mapError(() => new IssuerUnavailable())
    )
    if (response.status !== 200) {
      const failure = sessionFailure(yield* readFailure(response))
      return yield* failure instanceof AccessDenied ? failure : new IssuerUnavailable()
    }

    const reply = yield* response.json.pipe(
      Effect.flatMap(Schema.decodeUnknownEffect(Reply)),
      Effect.mapError(() => new IssuerUnavailable())
    )
    if (
      reply._tag !== "Verify" || reply.installation !== installation || reply.origin !== origin ||
      reply.issuer !== issuer || reply.application !== manifest.id
    ) return yield* new IssuerUnavailable()

    const { device, owner, scopes, expires } = reply
    return { verified: { device, owner, scopes, expires }, received: yield* Clock.currentTimeMillis }
  })

  // A refusal or an outage is never cached, so a device the owner pairs again works at once.
  const answers = yield* Cache.makeWith(lookup, {
    capacity: 4096,
    timeToLive: (exit) =>
      Exit.isSuccess(exit)
        ? Duration.millis(Math.max(0, Math.min(15000, exit.value.verified.expires - exit.value.received)))
        : Duration.zero
  })
  const revocations = yield* PubSub.sliding<DeviceId>(64)

  // Revocations are rare, so every signal drops every cached answer instead of tracking tokens per device. That
  // includes a reset, since a frame may have been missed whenever the watch is down.
  if (pairs) {
    const watch = yield* signals
    yield* PubSub.take(watch).pipe(
      Effect.flatMap((signal) =>
        signal._tag === "DeviceRevoked"
          ? Cache.invalidateAll(answers).pipe(Effect.andThen(PubSub.publish(revocations, signal.device)))
          : Cache.invalidateAll(answers)
      ),
      Effect.forever,
      Effect.forkScoped
    )
  }

  return Devices.of({
    // Expiry follows the clock `make` was built with, not the clock of the fiber that serves the request.
    verify: (token) =>
      Cache.get(answers, token).pipe(
        Effect.map(({ verified }) => verified),
        Effect.provideService(Clock.Clock, clock)
      ),
    revoked: PubSub.subscribe(revocations)
  })
})

/**
 * Provides {@link Devices} for `manifest`, fed by the `signals` of `installed`. Acquire it once per process.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const layer = (
  manifest: Pick<Manifest, "id" | "capabilities">,
  signals: Effect.Effect<PubSub.Subscription<Signal>, never, Scope.Scope>
) => Layer.effect(Devices, make(manifest, signals))
