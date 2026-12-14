/**
 * Seal a curated flat directory. The restore identity and the signing key stay outside it.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Config, Effect, FileSystem, Schema } from "effect"
import { join } from "node:path"

import { RecoveryError } from "../RecoveryPoint.ts"
import { decrypt, encrypt } from "./Encryption.ts"
import { checksum, load, publish } from "./Repository.ts"

const files = Schema.fromJsonString(Schema.Record(
  Schema.String.check(Schema.isPattern(/^[A-Za-z0-9][A-Za-z0-9_.-]{0,100}$/)),
  Schema.String
))

const required = [
  "vault",
  "postgres_password",
  "migrator_password",
  "engine_password",
  "runtime_password",
  "valkey_password"
]

/**
 * Protect the selected configuration with the same recipient as the private inventory.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const capture = Effect.fn("Recovery.bundle")(function*(id: string) {
  const fs = yield* FileSystem.FileSystem
  const source = yield* Config.String("RECOVERY_KIT")
  const names = yield* fs.readDirectory(source)

  if (required.some((name) => !names.includes(name))) return yield* new RecoveryError({ reason: "Incomplete" })

  const entries = yield* Effect.forEach(
    names,
    Effect.fnUntraced(function*(name) {
      const path = join(source, name)
      const stat = yield* fs.lstat(path)

      if (stat.type !== "File" || stat.size <= 0 || stat.size > 1048576) {
        return yield* new RecoveryError({ reason: "Incomplete" })
      }

      const bytes = yield* fs.readFile(path)

      return [name, Buffer.from(bytes).toString("base64")] as const
    })
  )

  const json = yield* Schema.encodeEffect(files)(Object.fromEntries(entries))
  const bytes = yield* encrypt(Buffer.from(json))
  const digest = checksum(bytes)

  yield* publish(id, "age", bytes)

  if (checksum(yield* load(id, "age")) !== digest) return yield* new RecoveryError({ reason: "Incomplete" })

  return digest
})

/**
 * Never overwrite a live configuration directory. Validate before writing any secret.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const open = Effect.fn("Recovery.openBundle")(
  function*(point: { readonly id: string; readonly bundle: string }, output?: string) {
    const fs = yield* FileSystem.FileSystem
    const bytes = yield* load(point.id, "age")

    if (checksum(bytes) !== point.bundle) return yield* new RecoveryError({ reason: "Incomplete" })

    const json = yield* decrypt(bytes)
    const entries = yield* Schema.decodeUnknownEffect(files)(json.toString("utf8"))

    if (required.some((name) => !Object.hasOwn(entries, name))) {
      return yield* new RecoveryError({ reason: "Incomplete" })
    }

    if (output) {
      yield* fs.makeDirectory(output, { mode: 0o700 })

      for (const [name, content] of Object.entries(entries)) {
        yield* fs.writeFile(join(output, name), Buffer.from(content, "base64"), { flag: "wx", mode: 0o600 })
      }
    }

    return { files: Object.keys(entries).length }
  }
)
