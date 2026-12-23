/**
 * Pass only an authenticated archive to the offline reader. The host never needs
 * the passphrase used by Console to derive this export's key.
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Hex } from "@envoyos/crypto/Digest"
import { decryptKit, downloadWindow, kitLimit, kitMagic, type KitRequest } from "@envoyos/protocol/RecoveryKit"
import { Clock, Config, Effect, FileSystem, type Redacted, Schema, Stream } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"
import { createCipheriv, randomBytes } from "node:crypto"

import { CapacityExceeded, HostBusy, HostStateInvalid, HostUsage, RecoveryRefused, ReviewChanged } from "./HostError.ts"
import { write, writeText } from "./StateFile.ts"

const pending = "kit-confirmation.json"
const evidence = "evidence/generation"
const id = Schema.String.check(Schema.isUUID())
const record = Schema.fromJsonString(Schema.Struct({
  id,
  owner: id,
  generation: Schema.String,
  hash: Schema.String,
  expires: Schema.Int
}))

const unreadable = (file: string) =>
  new HostStateInvalid({ message: "Cannot read " + file + " in the installation directory.", file })

const unwritable = (file: string) =>
  new HostStateInvalid({ message: "Cannot write " + file + " in the installation directory.", file })

/**
 * Decrypt a recovery kit with its passphrase.
 * @internal
 */
export const openKit = Effect.fnUntraced(function*(bytes: Uint8Array, passphrase: Redacted.Redacted<string>) {
  const raw = yield* decryptKit(bytes, passphrase).pipe(
    Effect.mapError(() =>
      new RecoveryRefused({ message: "Check the recovery kit and its passphrase.", reason: "Mismatch" })
    )
  )
  return Buffer.from(raw.buffer, raw.byteOffset, raw.length)
})

/**
 * Read and decrypt a recovery kit file.
 * @internal
 */
export const readKit = Effect.fnUntraced(function*(file: string, passphrase: Redacted.Redacted<string>) {
  const fs = yield* FileSystem.FileSystem
  const unreadable = new HostStateInvalid({ message: "Check the recovery kit file and passphrase.", file })
  const info = yield* fs.stat(file).pipe(Effect.mapError(() => unreadable))
  if (info.type !== "File" || !info.size || info.size > BigInt(kitLimit)) return yield* unreadable
  const bytes = yield* fs.readFile(file).pipe(Effect.mapError(() => unreadable))

  return yield* openKit(bytes, passphrase)
})

/**
 * Decrypt a recovery kit file and pipe it to standard output.
 * @internal
 */
export const streamKit = Effect.fnUntraced(function*(file: string, passphrase: Redacted.Redacted<string>) {
  if (process.stdout.isTTY) {
    return yield* new HostUsage({ message: "Pipe the decrypted kit directly to the isolated recovery job." })
  }

  const raw = yield* readKit(file, passphrase)
  yield* Effect.callback<void, HostStateInvalid>((resume) => {
    process.stdout.write(raw, (error) =>
      resume(
        error
          ? Effect.fail(new HostStateInvalid({ message: "Could not send the recovery kit to the recovery job." }))
          : Effect.void
      ))
  }).pipe(Effect.ensuring(Effect.sync(() => raw.fill(0))))
})

/**
 * Encrypt a kit for a browser download with the key from the request.
 * @internal
 */
export function protectKit(raw: Uint8Array, request: Extract<typeof KitRequest.Type, { action: "kit" }>) {
  const nonce = randomBytes(12)
  const header = Buffer.concat([kitMagic, Buffer.from(request.salt, "hex"), nonce])
  const cipher = createCipheriv("aes-256-gcm", Buffer.from(request.key, "hex"), nonce)
  cipher.setAAD(header)
  return Buffer.concat([header, cipher.update(raw), cipher.final(), cipher.getAuthTag()])
}

const pack = Effect.fnUntraced(function*(method: "portable" | "dokploy") {
  const fs = yield* FileSystem.FileSystem
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const vault = method === "portable" ? "/installation/secrets/vault" : "/keys/server/vault"
  const keys = method === "portable"
    ? [
      "postgres_password",
      "migrator_password",
      "runtime_password",
      "engine_password",
      "archive_key",
      "backup_password"
    ]
      .map((file) => "/installation/secrets/" + file)
    : [
      "admin/postgres_password",
      "migrate/migrator_password",
      "server/runtime_password",
      "server/engine_password",
      "server/archive_key",
      "backup/archive_key",
      "backup/backup_password"
    ].map((file) => "/keys/" + file)
  const invalid = new HostStateInvalid({
    message: "Check the installation key volumes before exporting a kit.",
    file: vault
  })
  const sealed = yield* fs.readFile(vault).pipe(Effect.mapError(() => invalid))
  const recorded = yield* fs.readFileString("evidence/vault").pipe(Effect.mapError(() => unreadable("evidence/vault")))
  if (sha256Hex(sealed) !== recorded.trim()) return yield* invalid

  for (const file of keys) {
    const info = yield* fs.lstat(file).pipe(Effect.mapError(() => invalid))
    if (info.type !== "File" || !Number(info.size)) return yield* invalid
  }

  const paths = method === "portable"
    ? [
      "-C",
      "/installation",
      "secrets",
      "state/managed",
      "state/providers",
      "state/installation.json",
      "state/provider-origin",
      ".env",
      "env",
      "publisher.pem",
      "state.json",
      "branding"
    ]
    : [
      "--transform=s,^host,managed,",
      "-C",
      "/keys",
      "admin",
      "migrate",
      "server",
      "backup",
      "-C",
      "/",
      "host",
      "providers"
    ]
  const packFailed = () =>
    new HostStateInvalid({ message: "Could not pack the installation files. Check them and retry." })
  // Every kit names its layout version, which recovery checks before reading anything else.
  const format = yield* fs.makeTempDirectoryScoped({ prefix: "kit-format-" }).pipe(Effect.mapError(packFailed))
  yield* fs.writeFileString(format + "/kit-format", "1\n").pipe(Effect.mapError(packFailed))
  const child = yield* spawner.spawn(ChildProcess.make("tar", [
    "-cf",
    "-",
    "--exclude=agent-busy",
    "--exclude=.agent.lock",
    "--exclude=kit-confirmation.json",
    "--exclude=kit-saved",
    "--exclude=*/evidence/saved",
    "--exclude=platform-hold",
    "--exclude=*.tmp",
    "--exclude=*.next",
    "--exclude=.pending-*",
    "--exclude=*.dump",
    "--exclude=recovery",
    ...paths,
    "-C",
    format,
    "kit-format"
  ], { stdin: "ignore", stderr: "ignore" })).pipe(Effect.mapError(packFailed))
  const chunks: Array<Uint8Array> = []
  let length = 0

  yield* Stream.runForEach(child.stdout.pipe(Stream.mapError(packFailed)), (chunk) => {
    length += chunk.length
    if (length > kitLimit - 52) {
      return Effect.fail(
        new CapacityExceeded({
          message: "The recovery kit is too large for a browser download.",
          required: length,
          available: kitLimit - 52
        })
      )
    }
    chunks.push(chunk)
    return Effect.void
  })
  if ((yield* child.exitCode.pipe(Effect.mapError(packFailed))) !== 0 || !length) return yield* packFailed()

  return Buffer.concat(chunks)
}, Effect.scoped)

const confirmation = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  if (!(yield* fs.exists(pending).pipe(Effect.mapError(() => unreadable(pending))))) return

  return yield* fs.readFileString(pending).pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(record)),
    Effect.mapError(() =>
      new HostStateInvalid({
        message: "The pending kit confirmation is unreadable. Download a new kit.",
        file: pending
      })
    )
  )
})

const remove = Effect.fnUntraced(function*(id: string) {
  const fs = yield* FileSystem.FileSystem
  for (const file of ["/exchange/out/kit-" + id, "/exchange/in/claimed-" + id]) {
    yield* fs.remove(file, { force: true }).pipe(Effect.mapError(() => unwritable(file)))
  }
})

/**
 * Remove a kit download whose confirmation window has expired.
 * @internal
 */
export const expireKit = Effect.gen(function*() {
  const item = yield* confirmation
  if (item && item.expires > 0 && item.expires <= (yield* Clock.currentTimeMillis)) {
    yield* remove(item.id)
    yield* write(pending, { ...item, expires: 0 })
  }
})

/**
 * Prepare or confirm a kit download for the owner.
 * @internal
 */
export const runKit = Effect.fnUntraced(function*(request: typeof KitRequest.Type, id: string, owner: string) {
  const fs = yield* FileSystem.FileSystem
  const current = yield* confirmation
  const readGeneration = fs.readFileString(evidence).pipe(Effect.mapError(() => unreadable(evidence)))
  const generation = yield* readGeneration
  if (yield* fs.exists("updating.json").pipe(Effect.mapError(() => unreadable("updating.json")))) {
    return yield* new HostBusy({ message: "Wait for the update to finish.", operation: "update" })
  }

  if (request.action === "confirmKit") {
    if (
      !current || current.owner !== owner || current.generation !== generation ||
      current.hash !== sha256Hex(request.proof)
    ) {
      return yield* new RecoveryRefused({
        message: "This kit does not match the current installation. Download and verify a new kit.",
        reason: "Mismatch"
      })
    }

    yield* writeText("evidence/saved", generation, 0o644)
    yield* writeText("kit-saved", generation)
    yield* remove(current.id)
    yield* fs.remove(pending).pipe(Effect.mapError(() => unwritable(pending)))
    return
  }

  const method = yield* Config.schema(Schema.Literals(["portable", "dokploy"]), "OS_INSTALL_METHOD").pipe(
    Effect.mapError(() => new HostStateInvalid({ message: "OS_INSTALL_METHOD must be portable or dokploy." }))
  )
  const raw = yield* pack(method)
  const ciphertext = protectKit(raw, request)
  const header = ciphertext.subarray(0, kitMagic.length + 16 + 12)
  const hash = sha256Hex(sha256Hex(Buffer.concat([header, Buffer.from(sha256Hex(raw), "hex")])))
  raw.fill(0)

  if (generation !== (yield* readGeneration)) {
    return yield* new ReviewChanged({ message: "Configuration changed during export. Try again." })
  }

  if (current) yield* remove(current.id)
  const expires = (yield* Clock.currentTimeMillis) + downloadWindow
  yield* write(pending, { id, owner, generation, hash, expires })

  const path = "/exchange/out/kit-" + id
  yield* fs.writeFile(path, ciphertext, { flag: "wx", mode: 0o644 }).pipe(
    Effect.andThen(fs.chmod(path, 0o644)),
    Effect.mapError(() => unwritable(path))
  )
})
