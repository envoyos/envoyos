/**
 * Encryption and rotation of owner-controlled service credentials.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { DecryptCommand, KMSClient } from "@aws-sdk/client-kms"
import { CurrentTransaction } from "@envoyos/database/Database"
import { outside } from "@envoyos/database/Isolation"
import { Forbidden, FreshSignInRequired, Invalid, Missing, Reauthorize, Unauthorized } from "@envoyos/sdk/Errors"
import { and, eq, ne, sql } from "drizzle-orm"
import { Context, Effect, FileSystem, Layer, Option, Redacted, Schema } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes, randomUUID } from "node:crypto"

import { audit, CurrentActor, RequestContext } from "./Contract.ts"
import { vaultConfig } from "./IdentityConfig.ts"
import { events, vault } from "./Schema.ts"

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

const version = Schema.String.check(Schema.isPattern(/^[a-z0-9_-]{1,32}$/))

const keys = Schema.fromJsonString(Schema.Struct({
  current: version,
  keys: Schema.Record(version, Schema.String.check(Schema.isPattern(/^[0-9a-f]{64}$/)))
}))

type Metadata = Pick<typeof vault.$inferSelect, "owner" | "service" | "purpose" | "id" | "version">

/**
 * A value encrypted for one vault record with the current key, ready for `replaceSealed`. Sealing needs no
 * transaction, so a large value can be encrypted before the write that stores it.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Sealed extends Metadata {
  readonly ciphertext: string
}

const associated = (record: Metadata) =>
  Buffer.from(JSON.stringify([record.owner, record.service, record.id, record.purpose, record.version]))

/**
 * A vault failure that conceals key material and credential contents.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class VaultError extends Schema.TaggedError<VaultError>()("VaultError", {
  cause: Schema.optional(Schema.Defect())
}) {}

const fileSource = Effect.gen(function*() {
  const config = yield* vaultConfig
  if (config.provider === "vault") {
    const { url, token } = config
    if (!url.startsWith("https://")) return yield* new VaultError()
    const response = yield* HttpClientRequest.get(url).pipe(
      HttpClientRequest.setHeader("X-Vault-Token", Redacted.value(token)),
      HttpClient.execute,
      Effect.flatMap(HttpClientResponse.filterStatusOk),
      Effect.flatMap(
        HttpClientResponse.schemaBodyJson(
          Schema.Struct({ data: Schema.Struct({ data: Schema.Struct({ ring: Schema.String }) }) })
        )
      ),
      Effect.provideService(FetchHttpClient.RequestInit, { redirect: "error" }),
      Effect.provideService(HttpClient.TracerDisabledWhen, () => true),
      Effect.timeout("5 seconds"),
      Effect.mapError((cause) => new VaultError({ cause }))
    )
    return Redacted.make(response.data.data.ring)
  }
  if (config.provider === "kms") {
    const { keyId: KeyId, region, ring: encrypted } = config
    const result = yield* Effect.acquireUseRelease(
      Effect.sync(() => new KMSClient({ region })),
      (client) =>
        Effect.tryPromise({
          try: (signal) =>
            client.send(
              new DecryptCommand({ KeyId, CiphertextBlob: Buffer.from(Redacted.value(encrypted), "base64") }),
              { abortSignal: signal }
            ),
          catch: (cause) => new VaultError({ cause })
        }),
      (client) => Effect.sync(() => client.destroy())
    ).pipe(Effect.timeout("10 seconds"), Effect.mapError((cause) => new VaultError({ cause })))
    if (!result.Plaintext) return yield* new VaultError()
    return Redacted.make(Buffer.from(result.Plaintext).toString("utf8"))
  }
  const file = config.file
  if (file === undefined) return yield* new VaultError()
  const fs = yield* FileSystem.FileSystem

  return Redacted.make(yield* fs.readFileString(file))
})

// The key ring when one is configured: an external secrets provider, `VAULT_FILE` or the development fixture key.
const optionalSource = Effect.gen(function*() {
  const config = yield* vaultConfig

  if (config.provider !== "database" || config.file !== undefined) return Option.some(yield* fileSource)

  const key = config.fixtureKey

  if (key !== undefined && Redacted.value(key)) {
    return Option.some(Redacted.make(JSON.stringify({ current: "dev", keys: { dev: Redacted.value(key) } })))
  }

  return Option.none<Redacted.Redacted<string>>()
})

/**
 * Derives a 32-byte key for one purpose from the vault's current key with HKDF-SHA256. Every process that loads the
 * same key ring derives the same key. Returns `None` when no key ring is configured. Rotating the current key
 * changes the derived key.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const derivedKey = Effect.fnUntraced(function*(info: string) {
  const source = yield* optionalSource
  if (Option.isNone(source)) return Option.none<Redacted.Redacted<Buffer>>()

  // A decode issue can quote the key ring, so it never becomes the cause.
  const ring = yield* Schema.decodeUnknownEffect(keys)(Redacted.value(source.value)).pipe(
    Effect.mapError(() => new VaultError())
  )
  const key = ring.keys[ring.current]
  if (!key) return yield* new VaultError()

  const derived = hkdfSync("sha256", Buffer.from(key, "hex"), Buffer.alloc(0), info, 32)
  return Option.some(Redacted.make(Buffer.from(derived)))
})

const make = Effect.fnUntraced(function*(source: Redacted.Redacted<string>) {
  // A decode issue can quote the key ring, so it never becomes the cause.
  const ring = yield* Schema.decodeUnknownEffect(keys)(Redacted.value(source)).pipe(
    Effect.mapError(() => new VaultError())
  )
  const current = ring.current
  const material = new Map(
    Object.entries(ring.keys).map(([name, key]) => [name, Redacted.make(Buffer.from(key, "hex"))])
  )

  if (!material.has(current)) return yield* new VaultError()

  const seal = Effect.fnUntraced(function*(record: Metadata, value: Redacted.Redacted<string>) {
    const key = material.get(current)

    if (!key) return yield* new VaultError()

    // Small secrets seal in microseconds. A large snapshot is CPU work that must not hold a transaction open.
    if (Redacted.value(value).length > 65536) yield* outside("credentials.seal")(Effect.void)

    return yield* Effect.try({
      try: () => {
        const nonce = randomBytes(12)
        const cipher = createCipheriv("aes-256-gcm", Redacted.value(key), nonce)
        cipher.setAAD(associated({ ...record, version: current }))

        return Buffer.concat([nonce, cipher.update(Redacted.value(value), "utf8"), cipher.final(), cipher.getAuthTag()])
          .toString("base64")
      },
      catch: (cause) => new VaultError({ cause })
    })
  })
  const open = Effect.fnUntraced(function*(record: typeof vault.$inferSelect) {
    const key = material.get(record.version)

    if (!key) return yield* new VaultError()

    return yield* Effect.try({
      try: () => {
        const buf = Buffer.from(record.ciphertext, "base64")
        const cipher = createDecipheriv("aes-256-gcm", Redacted.value(key), buf.subarray(0, 12), { authTagLength: 16 })
        cipher.setAAD(associated(record))
        cipher.setAuthTag(buf.subarray(-16))

        return Redacted.make(Buffer.concat([cipher.update(buf.subarray(12, -16)), cipher.final()]).toString("utf8"))
      },
      catch: (cause) => new VaultError({ cause })
    })
  })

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
    if (!material.has(sealed.version)) return yield* new VaultError()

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

  return { store, storeManaged, use, rotate, replace, seal: sealRecord, replaceSealed }
})

/**
 * Service that encrypts credentials, restricts use by owner, service and purpose, and rotates one record at
 * a time.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Credentials
  extends Context.Service<Credentials, Effect.Success<ReturnType<typeof make>>>()("@envoyos/identity/Credentials")
{
  static readonly layer = Layer.effect(Credentials, Effect.flatMap(fileSource, make))

  static readonly optionalLayer = Layer.unwrap(Effect.gen(function*() {
    const source = yield* optionalSource

    if (Option.isSome(source)) return Layer.effect(Credentials, make(source.value))

    const unavailable = () => Effect.fail(new VaultError())

    return Layer.succeed(
      Credentials,
      Credentials.of({
        storeManaged: unavailable,
        store: unavailable,
        use: unavailable,
        rotate: unavailable,
        replace: unavailable,
        seal: unavailable,
        replaceSealed: unavailable
      })
    )
  }))
}
