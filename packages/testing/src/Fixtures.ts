/**
 * Per-test app authority, provider availability, a metered provider and fake provider apps. No global state or
 * network access.
 * @stability unstable
 * @since 0.0.1
 */
import { AccessDenied, Authority, Grant } from "@envoyos/sdk/Access"
import { type Availability, Discovery } from "@envoyos/sdk/Capability"
import { type Contract, fake, type Handlers, simulate } from "@envoyos/sdk/Contracts"
import { ServiceError } from "@envoyos/sdk/Intelligence"
import { Clock, Effect, Layer, Ref, Schema } from "effect"
import { TestClock } from "effect/testing"

/**
 * Simulate an issuer with a clock starting at zero and mutable grants and capability states. Reuse the Layer across requests to test revocation.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const fixtures = Effect.fnUntraced(function*(
  principal: {
    readonly installation: string
    readonly actor: string
    readonly app: string
  },
  grants: ReadonlyArray<typeof Grant.Type> = [],
  availability: Readonly<Record<string, Availability>> = {}
) {
  const revoked = yield* Ref.make(false)
  const states = yield* Ref.make(new Map(Object.entries(availability)))
  const decode = Schema.decodeUnknownEffect(Schema.Array(Grant))
  const checked = yield* Ref.make(yield* decode(grants))
  const clock = yield* TestClock.make()
  const layer = Layer.mergeAll(
    Layer.succeed(Clock.Clock, clock),
    Layer.succeed(Authority, {
      current: Effect.gen(function*() {
        if (yield* Ref.get(revoked)) return yield* new AccessDenied()

        return { ...principal, grants: yield* Ref.get(checked) }
      })
    }),
    Layer.succeed(Discovery, {
      lookup: Effect.fnUntraced(function*(name: string) {
        if (yield* Ref.get(revoked)) return { _tag: "Denied" } as const

        return (yield* Ref.get(states)).get(name) ?? { _tag: "NotConfigured" } as const
      })
    })
  )

  return {
    layer,
    advance: (milliseconds: number) => clock.adjust(milliseconds),
    replaceGrants: (next: ReadonlyArray<typeof Grant.Type>) =>
      decode(next).pipe(Effect.flatMap((valid) => Ref.set(checked, valid))),
    revoke: Ref.set(revoked, true),
    set: (name: string, state: Availability) => Ref.update(states, (previous) => new Map(previous).set(name, state))
  }
})

/**
 * Simulate a bounded provider. Each accepted attempt consumes a unit, including failed calls.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const limited = Effect.fnUntraced(function*(limit: number) {
  const remaining = yield* Ref.make(
    yield* Schema.decodeUnknownEffect(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)))(limit)
  )
  const offline = yield* Ref.make(false)
  return {
    remaining: Ref.get(remaining),
    outage: (active: boolean) => Ref.set(offline, active),
    call: Effect.fnUntraced(function*<A, E, R>(operation: Effect.Effect<A, E, R>) {
      const accepted = yield* Ref.modify(remaining, (count) => [count > 0, Math.max(0, count - 1)])
      if (!accepted) return yield* Effect.fail({ _tag: "QuotaExceeded" } as const)
      if (yield* Ref.get(offline)) return yield* Effect.fail({ _tag: "Unavailable" } as const)
      return yield* operation
    })
  }
})

/**
 * Simulate another installed app from its generated contract, for the runtime's `Apps` service in unit tests. Each
 * call runs its handler at once and answers like Core: a failing handler ends the run `failed`, and a provider other
 * than `contract.app` answers `Missing`. To simulate several providers, use `simulate` from `@envoyos/sdk/Contracts`.
 *
 * ```ts
 * const apps = Layer.effect(Apps, provider(Notes, { create: { v1: ({ title }) => Effect.succeed({ id: "n1" }) } }))
 * ```
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const provider = <const C extends Contract, R = never>(contract: C, handlers: Handlers<C, R>) =>
  simulate([fake(contract, handlers)], () => new ServiceError({ reason: "Missing" }))
