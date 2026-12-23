/**
 * The vault key ring: where it is loaded from, the keys derived from it, and authenticated encryption of one vault
 * record with it.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { open as openSealed, seal as sealBytes } from "@envoyos/crypto/Seal"
import { outside } from "@envoyos/database/Isolation"
import { Effect, FileSystem, Option, Redacted, Schema } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"
import { createHmac, hkdfSync } from "node:crypto"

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
    // Only KMS installs load the AWS client, so every other process skips about a megabyte of startup code.
    const { DecryptCommand, KMSClient } = yield* Effect.promise(() => import("@aws-sdk/client-kms"))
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
 * data, so a ciphertext moved to another record fails to open. `fingerprint` is a keyed HMAC-SHA256 of a value for
 * one purpose, for columns that must match a secret without revealing it. It changes when the current key rotates.
 * `sealValue` and `openValue` keep a secret in a column outside the vault table, bound to a purpose and a subject.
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

  const currentKey = material.get(current)

  if (!currentKey) return yield* new VaultError()

  const seal = Effect.fnUntraced(function*(record: Metadata, value: Redacted.Redacted<string>) {
    const key = material.get(current)

    if (!key) return yield* new VaultError()

    // Small secrets seal in microseconds. A large snapshot is CPU work that must not hold a transaction open.
    if (Redacted.value(value).length > 65536) yield* outside("credentials.seal")(Effect.void)

    return yield* Effect.try({
      try: () =>
        sealBytes(Redacted.value(key), Redacted.value(value), associated({ ...record, version: current }))
          .toString("base64"),
      catch: (cause) => new VaultError({ cause })
    })
  })
  const open = Effect.fnUntraced(function*(record: typeof vault.$inferSelect) {
    const key = material.get(record.version)

    if (!key) return yield* new VaultError()

    return yield* Effect.try({
      try: () =>
        Redacted.make(
          openSealed(Redacted.value(key), Buffer.from(record.ciphertext, "base64"), associated(record)).toString("utf8")
        ),
      catch: (cause) => new VaultError({ cause })
    })
  })

  const fingerprint = (purpose: string, value: string) => {
    const info = "envoyos/credentials/fingerprint/" + purpose
    const derived = hkdfSync("sha256", Redacted.value(currentKey), Buffer.alloc(0), info, 32)

    return createHmac("sha256", Buffer.from(derived)).update(value).digest("base64url")
  }

  // A value Core keeps in its own tables: `<version>.<base64url>`, bound to its purpose and subject and openable for as
  // long as the ring holds that version. Key versions match `[a-z0-9_-]`, so the first dot ends the version.
  const bound = (purpose: string, subject: string, version: string) =>
    Buffer.from(JSON.stringify(["envoyos/vault/bound", purpose, subject, version]))

  const sealValue = (purpose: string, subject: string, value: Redacted.Redacted<string>) =>
    Effect.try({
      try: () =>
        current + "." +
        sealBytes(Redacted.value(currentKey), Redacted.value(value), bound(purpose, subject, current))
          .toString("base64url"),
      catch: (cause) => new VaultError({ cause })
    })

  const openValue = Effect.fnUntraced(function*(purpose: string, subject: string, stored: string) {
    const dot = stored.indexOf(".")
    const version = stored.slice(0, dot)
    const key = dot > 0 ? material.get(version) : undefined

    if (!key) return yield* new VaultError()

    return yield* Effect.try({
      try: () =>
        Redacted.make(
          openSealed(
            Redacted.value(key),
            Buffer.from(stored.slice(dot + 1), "base64url"),
            bound(purpose, subject, version)
          )
            .toString("utf8")
        ),
      catch: (cause) => new VaultError({ cause })
    })
  })

  return { current, has: (version: string) => material.has(version), seal, open, sealValue, openValue, fingerprint }
})
