/**
 * The vault key ring: where it is loaded from, the keys derived from it, and authenticated encryption of one vault
 * record with it.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { DecryptCommand, KMSClient } from "@aws-sdk/client-kms"
import { outside } from "@envoyos/database/Isolation"
import { Effect, FileSystem, Option, Redacted, Schema } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto"

import { vaultConfig } from "./IdentityConfig.ts"
import type { vault } from "./Schema.ts"

const version = Schema.String.check(Schema.isPattern(/^[a-z0-9_-]{1,32}$/))

const keys = Schema.fromJsonString(Schema.Struct({
  current: version,
  keys: Schema.Record(version, Schema.String.check(Schema.isPattern(/^[0-9a-f]{64}$/)))
}))

/**
 * The columns that identify one vault record and bind its ciphertext to that record.
 * @internal
 */
export type Metadata = Pick<typeof vault.$inferSelect, "owner" | "service" | "purpose" | "id" | "version">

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

/**
 * Loads the configured key ring: an external secrets provider, `VAULT_FILE` or nothing.
 *
 * @internal
 */
export const ringSource = Effect.gen(function*() {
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

/**
 * The key ring when one is configured: an external secrets provider, `VAULT_FILE` or the development fixture key.
 *
 * @internal
 */
export const optionalSource = Effect.gen(function*() {
  const config = yield* vaultConfig

  if (config.provider !== "database" || config.file !== undefined) return Option.some(yield* ringSource)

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

/**
 * Decodes a key ring and returns the record cipher for it: `seal` encrypts with the current key and `open` decrypts
 * with the key the record names. The record's owner, service, ID, purpose and key version are bound as associated
 * data, so a ciphertext moved to another record fails to open.
 *
 * @internal
 */
export const keyRing = Effect.fnUntraced(function*(source: Redacted.Redacted<string>) {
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
        const sealed = Buffer.from(record.ciphertext, "base64")
        const cipher = createDecipheriv("aes-256-gcm", Redacted.value(key), sealed.subarray(0, 12), {
          authTagLength: 16
        })
        cipher.setAAD(associated(record))
        cipher.setAuthTag(sealed.subarray(-16))

        return Redacted.make(Buffer.concat([cipher.update(sealed.subarray(12, -16)), cipher.final()]).toString("utf8"))
      },
      catch: (cause) => new VaultError({ cause })
    })
  })

  return { current, has: (version: string) => material.has(version), seal, open }
})
