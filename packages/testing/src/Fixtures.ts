/**
 * Per-test app authority and provider availability. No global state or network access.
 * @stability unstable
 * @since 0.0.1
 */
import { AccessDenied, Authority, Grant } from "@envoyos/sdk/Access"
import { type Availability, Discovery } from "@envoyos/sdk/Capability"
import { Effect, Layer, Ref, Schema } from "effect"

/**
 * Make a fresh principal and mutable capability states. Reuse the Layer across requests to test revocation.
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
  const checked = yield* Schema.decodeUnknownEffect(Schema.Array(Grant))(grants)
  const layer = Layer.merge(
    Layer.succeed(Authority, {
      current: Effect.gen(function*() {
        if (yield* Ref.get(revoked)) return yield* new AccessDenied()

        return { ...principal, grants: checked }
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
export const provider = Effect.fnUntraced(function*(limit: number) {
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
