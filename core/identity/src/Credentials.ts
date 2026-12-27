/**
 * Owner-controlled service credentials: storing, using, replacing and rotating vault records.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { CurrentTransaction } from "@envoyos/database/Database"
import { Forbidden, FreshSignInRequired, Invalid, Missing, Reauthorize, Unauthorized } from "@envoyos/sdk/Errors"
import { and, eq, ne, sql } from "drizzle-orm"
import { Context, Effect, Layer, Option, Redacted, Schema } from "effect"
import { randomUUID } from "node:crypto"

import { audit, CurrentActor, RequestContext } from "./Contract.ts"
import { events, vault } from "./Schema.ts"
import { keyRing, type Metadata, optionalSource, ringSource, type Sealed, VaultError } from "./Vault.ts"

/**
 * The failures of `Credentials.use` besides the actor checks, re-exported so packages that only depend on identity can
 * name them in inferred types.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export { Missing, Reauthorize } from "@envoyos/sdk/Errors"

/**
 * Read last use from the audit log. Credential reads can share a lock without upgrading it to a write.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const lastUsedAt = sql<number | null>`(select max(${events.at}) from ${events}
  where ${events.target} = ${vault.id}::text and ${events.action} = 'credential.use')`.mapWith(Number)

/**
 * Every platform service that keeps records in the vault. An installed app's own key is stored under its app ID
 * with purpose `integration` instead. Restore decides per service whether a record stays usable, so adding a
 * service here fails to compile until that decision is made in `@envoyos/recovery/restore/Authority`.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const VaultService = Schema.Literals([
  "agent",
  "ai",
  "api-client",
  "approval",
  "integrations",
  "memory",
  "notifications",
  "program",
  "setup",
  "sync",
  "tool-flow",
  "tool-input",
  "webhooks"
])

/**
 * A platform service that keeps records in the vault.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type VaultService = typeof VaultService.Type

// The prefix of a value `sealValue` kept without a key ring. A key version never contains a colon. Such a value
// still opens once a ring is configured: whoever can write it could write any other column too.
const clear = "clear:"

const opened = (stored: string) => Redacted.make(stored.slice(clear.length))

const make = Effect.fnUntraced(function*(source: Redacted.Redacted<string>) {
  const { current, has, seal, open, sealValue, openValue, fingerprint } = yield* keyRing(source)

  const save = Effect.fn("Credentials.store")(
    function*(service: VaultService, purpose: string, value: Redacted.Redacted<string>) {
      const tx = yield* CurrentTransaction
      const actor = yield* CurrentActor
      const { now } = yield* RequestContext

      if (!actor) return yield* new Unauthorized()
      if (actor.kind !== "owner") return yield* new Forbidden()

      const row = { id: randomUUID(), owner: actor.id, service, purpose, version: current }
      const ciphertext = yield* seal(row, value)
      yield* tx.insert(vault).values({ ...row, ciphertext, createdAt: now })
      yield* audit("credential.store", row.id)

      return row.id
    }
  )

  const store = Effect.fnUntraced(
    function*(service: VaultService, purpose: string, value: Redacted.Redacted<string>) {
      const actor = yield* CurrentActor

      if (actor?.kind === "owner" && !actor.fresh) return yield* new FreshSignInRequired()

      return yield* save(service, purpose, value)
    }
  )

  const storeManaged = Effect.fnUntraced(function*(
    service: Extract<VaultService, "agent" | "approval" | "program">,
    purpose: string,
    value: Redacted.Redacted<string>
  ) {
    if (service !== "agent" && service !== "approval" && service !== "program") {
      return yield* new Invalid({ field: "service" })
    }

    return yield* save(service, purpose, value)
  })

  const use = Effect.fn("Credentials.use")(
    function*<A, E, R>(
      id: string,
      service: VaultService,
      purpose: string,
      operation: (value: Redacted.Redacted<string>) => Effect.Effect<A, E, R>
    ) {
      const tx = yield* CurrentTransaction
      const actor = yield* CurrentActor

      if (!actor) return yield* new Unauthorized()
      if (actor.kind !== "owner") return yield* new Forbidden()

      const [row] = yield* tx.select().from(vault).where(
        and(eq(vault.id, id), eq(vault.owner, actor.id), eq(vault.service, service), eq(vault.purpose, purpose))
      ).for("share")

      // Neither case means the session is gone, so neither may answer 401 and sign the browser out. Restore suspends
      // every vault record until the owner reconnects the account that uses it.
      if (!row) return yield* new Missing()
      if (row.suspended) return yield* new Reauthorize()

      yield* audit("credential.use", id)

      return yield* operation(yield* open(row))
    }
  )

  const rotate = Effect.fn("Credentials.rotate")(function*() {
    const tx = yield* CurrentTransaction
    const actor = yield* CurrentActor
    const { now } = yield* RequestContext

    if (!actor) return yield* new Unauthorized()
    if (actor.kind !== "owner") return yield* new Forbidden()
    if (!actor.fresh) return yield* new FreshSignInRequired()

    const [row] = yield* tx.select().from(vault).where(
      and(eq(vault.owner, actor.id), ne(vault.version, current))
    ).limit(1).for("update")

    if (!row) return { complete: true }

    const ciphertext = yield* seal(row, yield* open(row))
    yield* tx.update(vault).set({ version: current, ciphertext, rotatedAt: now }).where(eq(vault.id, row.id))
    yield* audit("credential.rotate", row.id)

    return { complete: false, id: row.id }
  })

  const replace = Effect.fn("Credentials.replace")(function*(
    id: string,
    service: VaultService,
    purpose: string,
    value: Redacted.Redacted<string>
  ) {
    const tx = yield* CurrentTransaction
    const actor = yield* CurrentActor
    const { now } = yield* RequestContext

    if (!actor) return yield* new Unauthorized()
    if (actor.kind !== "owner") return yield* new Forbidden()

    const [row] = yield* tx.select().from(vault).where(and(
      eq(vault.id, id),
      eq(vault.owner, actor.id),
      eq(vault.service, service),
      eq(vault.purpose, purpose),
      eq(vault.suspended, false)
    )).for("update")

    if (!row) return yield* new Missing()

    const ciphertext = yield* seal(row, value)

    yield* tx.update(vault).set({ ciphertext, version: current, rotatedAt: now }).where(eq(vault.id, id))
    yield* audit("credential.replace", row.id)
  })

  const sealRecord = Effect.fn("Credentials.seal")(
    function*(record: Omit<Metadata, "version">, value: Redacted.Redacted<string>) {
      const sealed = { ...record, version: current }
      return { ...sealed, ciphertext: yield* seal(sealed, value) } satisfies Sealed
    }
  )

  // The caller fences the write with its own row. This only checks that the record still exists for the actor.
  const replaceSealed = Effect.fn("Credentials.replaceSealed")(function*(sealed: Sealed) {
    const tx = yield* CurrentTransaction
    const actor = yield* CurrentActor
    const { now } = yield* RequestContext

    if (!actor) return yield* new Unauthorized()
    if (actor.kind !== "owner") return yield* new Forbidden()
    if (actor.id !== sealed.owner) return yield* new Missing()
    if (!has(sealed.version)) return yield* new VaultError()

    const [row] = yield* tx.select({ id: vault.id }).from(vault).where(and(
      eq(vault.id, sealed.id),
      eq(vault.owner, sealed.owner),
      eq(vault.service, sealed.service),
      eq(vault.purpose, sealed.purpose),
      eq(vault.suspended, false)
    )).for("update")

    if (!row) return yield* new Missing()

    yield* tx.update(vault).set({ ciphertext: sealed.ciphertext, version: sealed.version, rotatedAt: now })
      .where(eq(vault.id, row.id))
    yield* audit("credential.replace", row.id)
  })

  return {
    store,
    storeManaged,
    use,
    rotate,
    replace,
    seal: sealRecord,
    replaceSealed,
    sealValue,
    openValue: (purpose: string, subject: string, stored: string) =>
      stored.startsWith(clear) ? Effect.succeed(opened(stored)) : openValue(purpose, subject, stored),
    fingerprint: (purpose: string, value: string): Effect.Effect<string, VaultError> =>
      Effect.succeed(fingerprint(purpose, value))
  }
})

/**
 * Service that encrypts credentials, restricts use by owner, service and purpose, and rotates one record at
 * a time. `sealValue` and `openValue` keep a secret in another table's column, bound to a purpose and a subject:
 * rotation does not reseal those, so the ring keeps a key version while any stored value names it. Without a key ring
 * (`optionalLayer`) `sealValue` keeps the value in the clear, and `openValue` opens such a value with or without one.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Credentials
  extends Context.Service<Credentials, Effect.Success<ReturnType<typeof make>>>()("@envoyos/identity/Credentials")
{
  static readonly layer = Layer.effect(Credentials, Effect.flatMap(ringSource, make))

  static readonly optionalLayer = Layer.unwrap(Effect.gen(function*() {
    const source = yield* optionalSource

    if (Option.isSome(source)) return Layer.effect(Credentials, make(source.value))

    const unavailable = () => Effect.fail(new VaultError())

    // Without a key ring nothing here is secret from the database: a value is stored in the clear, as exposed as
    // the column that holds it.
    const sealValue = (_purpose: string, _subject: string, value: Redacted.Redacted<string>) =>
      Effect.succeed(clear + Redacted.value(value))
    const openValue = (_purpose: string, _subject: string, stored: string) =>
      stored.startsWith(clear) ? Effect.succeed(opened(stored)) : unavailable()

    return Layer.succeed(
      Credentials,
      Credentials.of({
        storeManaged: unavailable,
        store: unavailable,
        use: unavailable,
        rotate: unavailable,
        replace: unavailable,
        seal: unavailable,
        replaceSealed: unavailable,
        sealValue,
        openValue,
        fingerprint: unavailable
      })
    )
  }))
}
