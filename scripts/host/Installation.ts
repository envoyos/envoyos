/**
 * Owner choices and the verified release running on a single installation.
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Hex } from "@envoyos/crypto/Digest"
import { secretHex } from "@envoyos/crypto/Random"
import { Address, hostsFor } from "@envoyos/protocol/Domains"
import { Effect, FileSystem, Path, Redacted, Schema } from "effect"
import { createPublicKey, randomBytes, randomUUID } from "node:crypto"

import { compareVersions, decodeRelease, type Release } from "../distribution/Manifest.ts"
import {
  initialEnvironment,
  readEnvironment,
  resolveEnvironment,
  type Settings,
  settings,
  validateEnvironment
} from "./Environment.ts"

const installationState = Schema.Struct({
  project: settings.fields.project,
  values: Schema.Record(Schema.String, Schema.String)
})

/**
 * A Core database volume: the project name and a random suffix per slot.
 * @internal
 */
export const volumeName = Schema.String.check(Schema.isPattern(/^os-[a-f0-9]{16}-[a-f0-9]{16}$/))

const slot = Schema.Struct({ signed: Schema.String, volume: volumeName })

/** @internal */
export type Slot = typeof slot.Type

const journal = Schema.Struct({ current: slot, previous: Schema.NullOr(slot) })

/** @internal */
export type State = typeof journal.Type

/**
 * Replace a file so that a crash leaves either the old or the new contents, never a short file. The contents and
 * mode reach the disk before the rename, and the directory entry after it.
 * @internal
 */
export const writeText = Effect.fnUntraced(function*(file: string, value: string, mode = 0o600) {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const directory = path.dirname(file)
  // The temporary file shares the destination's directory, so the rename never crosses a mount.
  const temporary = path.join(directory, ".pending-" + randomUUID())

  yield* Effect.gen(function*() {
    yield* Effect.scoped(Effect.gen(function*() {
      const handle = yield* fs.open(temporary, { flag: "wx", mode })

      yield* handle.writeAll(new TextEncoder().encode(value))
      // The open mode is subject to the umask.
      yield* fs.chmod(temporary, mode)
      yield* handle.sync
    }))
    yield* fs.rename(temporary, file)
  }).pipe(Effect.onError(() => fs.remove(temporary, { force: true }).pipe(Effect.orDie)))

  yield* Effect.scoped(Effect.flatMap(fs.open(directory), (handle) => handle.sync))
})

/** @internal */
export const write = (file: string, value: unknown, mode = 0o600) =>
  writeText(file, JSON.stringify(value, null, 2) + "\n", mode)

/** @internal */
export const initialize = Effect.fnUntraced(
  function*(
    input: Omit<Settings, "project"> & {
      pem: string
      name: string
      https?: boolean
      httpsApps?: string
      browserSetup?: boolean
      homeSubdomain?: boolean
      routing?: "explicit" | "wildcard"
      storage?: Redacted.Redacted<string>
      backup?: Redacted.Redacted<string>
    }
  ) {
    const fs = yield* FileSystem.FileSystem
    const { pem, name, https, httpsApps, browserSetup, homeSubdomain, routing, storage, backup, ...choices } = input
    const config = yield* Schema.decodeUnknownEffect(settings)({
      ...choices,
      project: "os-" + randomBytes(8).toString("hex")
    })
    const publicKey = yield* Effect.try({
      try: () => createPublicKey(pem),
      catch: () => "Invalid publisher public key."
    })
    if (publicKey.asymmetricKeyType !== "ed25519" || pem.includes("PRIVATE KEY")) {
      return yield* Effect.fail("Supply the publisher's Ed25519 public key.")
    }
    if ((yield* fs.readDirectory(".")).length) {
      return yield* Effect.fail("Run init inside a new, empty installation directory.")
    }
    if (/["\\\r\n\0]/.test(name)) {
      return yield* Effect.fail("Choose a single-line name without double quotes or backslashes.")
    }
    if (httpsApps && !/^[a-z0-9,-]+$/.test(httpsApps)) return yield* Effect.fail("Invalid app labels.")
    const environment = initialEnvironment(config, name) + (homeSubdomain ? "OS_HOME_SUBDOMAIN=home\n" : "") +
      (https ? "OS_HTTPS=managed\n" : "") +
      // The private installer address has no stable relying party, so passkeys stay off there.
      (config.domain === "workspace.localhost" ? "OS_PASSKEYS=off\n" : "") +
      (httpsApps ? "OS_HTTPS_APPS=" + httpsApps + "\n" : "") +
      (browserSetup ? "OWNER_SETUP_MODE=browser\n" : "") +
      "OS_ROUTING=" + (routing ?? "explicit") + "\n" +
      (storage ? Redacted.value(storage) : "") + (backup ? Redacted.value(backup) : "")
    yield* resolveEnvironment(config.project, yield* validateEnvironment(yield* readEnvironment(".", environment)))

    yield* fs.chmod(".", 0o700)
    yield* fs.makeDirectory("secrets", { mode: 0o700 })
    yield* fs.makeDirectory("control")
    // Only this directory is shared with the non-root server. The sticky bit stops other accounts from removing or
    // replacing its files, and only requests carrying the control_key MAC authorize host commands.
    yield* fs.chmod("control", 0o1733)
    yield* fs.makeDirectory("releases")
    yield* fs.makeDirectory("backups", { mode: 0o700 })
    for (const name of ["postgres", "runtime", "engine", "migrator", "valkey", "backup"]) {
      const file = "secrets/" + name + "_password"
      yield* fs.writeFileString(file, secretHex(), { flag: "wx" })
      yield* fs.chmod(file, 0o444)
    }
    yield* writeText("secrets/archive_key", secretHex(), 0o444)
    yield* writeText("secrets/control_key", secretHex(), 0o444)
    yield* write("secrets/vault", { current: "v1", keys: { v1: secretHex() } })
    yield* fs.chmod("secrets/vault", 0o444)
    yield* fs.makeDirectory("env", { mode: 0o700 })
    yield* fs.makeDirectory("state", { mode: 0o700 })
    yield* fs.makeDirectory("state/managed/evidence", { recursive: true, mode: 0o755 })
    yield* fs.chmod("state/managed/evidence", 0o755)
    const vault = sha256Hex(yield* fs.readFile("secrets/vault"))
    yield* writeText("state/managed/evidence/vault", vault, 0o644)
    yield* writeText("state/managed/evidence/generation", randomUUID(), 0o644)
    yield* fs.makeDirectory("branding", { mode: 0o755 })
    yield* fs.chmod("branding", 0o755)
    yield* fs.writeFileString("publisher.pem", pem, { flag: "wx" })
    yield* writeText(".env", environment)
    yield* write("state/installation.json", { project: config.project, values: {} })
  }
)

/** @internal */
export const installation = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const { project, values } = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(installationState))(
    yield* fs.readFileString("state/installation.json")
  )
  const key = yield* fs.readFileString("publisher.pem")
  const verify = (raw: string) =>
    Effect.try({ try: () => decodeRelease(raw, key), catch: () => "Invalid release signature or manifest." })
  const read = (file: string) =>
    fs.readFileString(file).pipe(Effect.flatMap(Schema.decodeUnknownEffect(Schema.fromJsonString(journal))))
  const state = (yield* fs.exists("state.json")) ? yield* read("state.json") : null
  const deployment = yield* resolveEnvironment(project, state ? Redacted.make(values) : yield* readEnvironment("."))
  const validate = Effect.fnUntraced(function*(target: Slot) {
    const release = yield* verify(target.signed)
    if (!target.volume.startsWith(project + "-")) {
      return yield* Effect.fail("Invalid database volume.")
    }
    return release
  })
  const active = state ? yield* validate(state.current) : null
  const routes = "state/providers/domain.json"
  const address = state && (yield* fs.exists(routes))
    ? yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Address))(yield* fs.readFileString(routes))
    : undefined
  return { ...deployment, verify, read, state, validate, active, ...(address ? { address } : {}) }
})

/** @internal */
export function effectiveHome(host: Host) {
  return host.address ? hostsFor(host.address)[0]! : host.home
}

/** @internal */
export type Host = Effect.Success<typeof installation>

/** @internal */
export function upgradeProblem(active: Release, next: Release) {
  if (compareVersions(next.version, active.version) < 0) {
    return "Older channel release. Use rollback for compatible versions."
  }
  if (active.version === next.version && JSON.stringify(active) !== JSON.stringify(next)) {
    return "A published version changed."
  }
  if (active.migrations.some((m, i) => m !== next.migrations[i])) {
    return "Migration history diverges from the installed release."
  }
}

/** @internal */
export const download = Effect.fnUntraced(function*(url: string, max: number) {
  const response = yield* Effect.tryPromise((signal) =>
    fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(60000)]) })
  )
  if (!response.ok || !response.body || (url.startsWith("https:") && !response.url.startsWith("https:"))) {
    return yield* Effect.fail("Release download failed.")
  }
  const reader = response.body.getReader()
  const chunks: Array<Uint8Array> = []
  let size = 0
  while (true) {
    const chunk = yield* Effect.tryPromise(() => reader.read())
    if (chunk.done) break
    size += chunk.value.length
    if (size > max) {
      yield* Effect.tryPromise(() => reader.cancel())
      return yield* Effect.fail("Release download too large.")
    }
    chunks.push(chunk.value)
  }
  return Buffer.concat(chunks)
})

/** @internal */
export const candidate = Effect.fnUntraced(function*(host: Host) {
  const { feed, channel } = host.config
  const signed = (yield* download(feed.replace(/\/$/, "") + "/" + channel + ".json", 1024 * 1024)).toString()
  const release = yield* host.verify(signed)
  if (release.channel !== channel) return yield* Effect.fail("Unexpected release channel.")
  if (host.active) {
    const reason = upgradeProblem(host.active, release)
    if (reason) return yield* Effect.fail(reason)
  }
  return { signed, release }
})
