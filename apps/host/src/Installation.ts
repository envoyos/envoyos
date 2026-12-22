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

import {
  initialEnvironment,
  readEnvironment,
  resolveEnvironment,
  type Settings,
  settings,
  validateEnvironment
} from "./Environment.ts"
import {
  CapacityExceeded,
  HostPrecondition,
  HostStateInvalid,
  HostUsage,
  ReleaseRejected,
  RemoteUnavailable
} from "./HostError.ts"
import { compareVersions, decodeRelease, type Release } from "./Manifest.ts"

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

/**
 * A release and database volume pair.
 * @internal
 */
export type Slot = typeof slot.Type

const journal = Schema.Struct({ current: slot, previous: Schema.NullOr(slot) })

/**
 * The current slot and the one before it.
 * @internal
 */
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
  }).pipe(Effect.mapError(() => new HostStateInvalid({ message: "Cannot write " + file + ".", file })))
})

/**
 * Write a JSON state file atomically.
 * @internal
 */
export const write = (file: string, value: unknown, mode = 0o600) =>
  writeText(file, JSON.stringify(value, null, 2) + "\n", mode)

/**
 * The active domain record, as the agent container mounts it and as the host sees it in the installation directory.
 * @internal
 */
export const domainRecord = { agent: "/providers/domain.json", host: "state/providers/domain.json" } as const

/**
 * Create a fresh installation in an empty directory. The tree is built in a private staging directory and moved into
 * place entry by entry, `state/installation.json` last, so a failure leaves the directory empty and a directory that
 * has `state/installation.json` is complete.
 * @internal
 */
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
    },
    root = "."
  ) {
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    const { pem, name, https, httpsApps, browserSetup, homeSubdomain, routing, storage, backup, ...choices } = input
    const unwritable = new HostStateInvalid({
      message: "Cannot create the installation files in this directory.",
      file: root
    })

    const present = (file: string) => fs.exists(path.join(root, file)).pipe(Effect.mapError(() => unwritable))
    if ((yield* present("state/installation.json")) && !(yield* present("state.json"))) {
      return yield* new HostPrecondition({
        message: "This directory is initialized but not deployed.",
        next: "Run envoyos deploy to finish the installation."
      })
    }
    if ((yield* fs.readDirectory(root).pipe(Effect.mapError(() => unwritable))).length) {
      return yield* new HostPrecondition({
        message: "The installation directory is not empty.",
        next: "Run the command again inside a new, empty directory."
      })
    }

    const config = yield* Schema.decodeUnknownEffect(settings)({
      ...choices,
      project: "os-" + randomBytes(8).toString("hex")
    }).pipe(Effect.mapError(() =>
      new HostUsage({
        message: "Supply a hostname for --domain, an HTTPS URL for --feed and a port from 1024 to 65535."
      })
    ))
    const publicKey = yield* Effect.try({
      try: () => createPublicKey(pem),
      catch: () => new HostUsage({ message: "The publisher key is not a valid public key PEM." })
    })
    if (publicKey.asymmetricKeyType !== "ed25519" || pem.includes("PRIVATE KEY")) {
      return yield* new HostUsage({ message: "Supply the publisher's Ed25519 public key." })
    }
    if (/["\\\r\n\0]/.test(name)) {
      return yield* new HostUsage({ message: "Choose a single-line name without double quotes or backslashes." })
    }
    if (httpsApps && !/^[a-z0-9,-]+$/.test(httpsApps)) {
      return yield* new HostUsage({ message: "List lowercase app labels separated by commas, for example tide,notes." })
    }
    const environment = initialEnvironment(config, name) + (homeSubdomain ? "OS_HOME_SUBDOMAIN=home\n" : "") +
      (https ? "OS_HTTPS=managed\n" : "") +
      // The private installer address has no stable relying party, so passkeys stay off there.
      (config.domain === "workspace.localhost" ? "OS_PASSKEYS=off\n" : "") +
      (httpsApps ? "OS_HTTPS_APPS=" + httpsApps + "\n" : "") +
      (browserSetup ? "OWNER_SETUP_MODE=browser\n" : "") +
      "OS_ROUTING=" + (routing ?? "explicit") + "\n" +
      (storage ? Redacted.value(storage) : "") + (backup ? Redacted.value(backup) : "")
    yield* resolveEnvironment(config.project, yield* validateEnvironment(yield* readEnvironment(root, environment)))

    const staging = path.join(root, ".init-" + randomUUID())
    const at = (file: string) => path.join(staging, file)
    const moved: Array<string> = []

    yield* Effect.gen(function*() {
      yield* fs.makeDirectory(staging, { mode: 0o700 })
      yield* fs.makeDirectory(at("secrets"), { mode: 0o700 })
      yield* fs.makeDirectory(at("control"))
      // Only this directory is shared with the non-root server. The sticky bit stops other accounts from removing or
      // replacing its files, and only requests carrying the control_key MAC authorize host commands.
      yield* fs.chmod(at("control"), 0o1733)
      yield* fs.makeDirectory(at("releases"))
      yield* fs.makeDirectory(at("backups"), { mode: 0o700 })
      for (const name of ["postgres", "runtime", "engine", "migrator", "valkey", "backup"]) {
        const file = at("secrets/" + name + "_password")
        yield* fs.writeFileString(file, secretHex(), { flag: "wx" })
        yield* fs.chmod(file, 0o444)
      }
      yield* writeText(at("secrets/archive_key"), secretHex(), 0o444)
      yield* writeText(at("secrets/control_key"), secretHex(), 0o444)
      yield* write(at("secrets/vault"), { current: "v1", keys: { v1: secretHex() } })
      yield* fs.chmod(at("secrets/vault"), 0o444)
      yield* fs.makeDirectory(at("env"), { mode: 0o700 })
      yield* fs.makeDirectory(at("state"), { mode: 0o700 })
      yield* fs.makeDirectory(at("state/managed/evidence"), { recursive: true, mode: 0o755 })
      yield* fs.chmod(at("state/managed/evidence"), 0o755)
      const vault = sha256Hex(yield* fs.readFile(at("secrets/vault")))
      yield* writeText(at("state/managed/evidence/vault"), vault, 0o644)
      yield* writeText(at("state/managed/evidence/generation"), randomUUID(), 0o644)
      yield* fs.makeDirectory(at("branding"), { mode: 0o755 })
      yield* fs.chmod(at("branding"), 0o755)
      yield* fs.writeFileString(at("publisher.pem"), pem, { flag: "wx" })
      yield* writeText(at(".env"), environment)

      yield* fs.chmod(root, 0o700)
      for (const entry of yield* fs.readDirectory(staging)) {
        yield* fs.rename(at(entry), path.join(root, entry))
        moved.push(entry)
      }
      yield* fs.remove(staging)
      yield* write(path.join(root, "state/installation.json"), { project: config.project, values: {} })
    }).pipe(
      Effect.onError(() =>
        Effect.forEach(
          [staging, ...moved.map((entry) => path.join(root, entry))],
          (file) => fs.remove(file, { recursive: true, force: true }),
          { discard: true }
        ).pipe(Effect.orDie)
      ),
      Effect.mapError(() => unwritable)
    )
  }
)

/**
 * Load the installation's configuration, state and release verifier.
 * @internal
 */
export const installation = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const unreadable = (file: string) =>
    new HostStateInvalid({ message: "Cannot read " + file + " in the installation directory.", file })
  const readText = (file: string) => fs.readFileString(file).pipe(Effect.mapError(() => unreadable(file)))
  const present = (file: string) => fs.exists(file).pipe(Effect.mapError(() => unreadable(file)))
  const decode = <S extends Schema.Top>(schema: S, file: string) =>
    readText(file).pipe(
      Effect.flatMap(Schema.decodeUnknownEffect(Schema.fromJsonString(schema))),
      Effect.mapError(() => unreadable(file))
    )

  if (!(yield* present("state/installation.json"))) {
    return yield* new HostPrecondition({
      message: "This directory is not an EnvoyOS installation.",
      next: "Run the command inside the installation directory, or create one with envoyos install."
    })
  }
  const { project, values } = yield* decode(installationState, "state/installation.json")
  const key = yield* readText("publisher.pem")
  const verify = (raw: string) =>
    Effect.try({
      try: () => decodeRelease(raw, key),
      catch: () =>
        new ReleaseRejected({ message: "The release signature or manifest is invalid.", reason: "Signature" })
    })
  const read = (file: string) => decode(journal, file)
  const state = (yield* present("state.json")) ? yield* read("state.json") : null
  const deployment = yield* resolveEnvironment(project, state ? Redacted.make(values) : yield* readEnvironment("."))
  const validate = Effect.fnUntraced(function*(target: Slot) {
    const release = yield* verify(target.signed)
    if (!target.volume.startsWith(project + "-")) {
      return yield* new HostStateInvalid({
        message: "The database volume does not belong to this installation.",
        file: "state.json"
      })
    }
    return release
  })
  const active = state ? yield* validate(state.current) : null
  const address = state && (yield* present(domainRecord.host))
    ? yield* decode(Address, domainRecord.host)
    : undefined
  return { ...deployment, verify, read, state, validate, active, ...(address ? { address } : {}) }
})

/**
 * The home host name of the installation.
 * @internal
 */
export function effectiveHome(host: Host) {
  return host.address ? hostsFor(host.address)[0]! : host.home
}

/**
 * The loaded installation.
 * @internal
 */
export type Host = Effect.Success<typeof installation>

/**
 * The reason a release cannot replace the active one, if any.
 * @internal
 */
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

/**
 * Download a file of at most `max` bytes.
 * @internal
 */
export const download = Effect.fnUntraced(function*(url: string, max: number) {
  const unavailable = (status?: number) =>
    new RemoteUnavailable({ message: "The release download from " + url + " failed.", url, status })
  const response = yield* Effect.tryPromise({
    try: (signal) => fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(60000)]) }),
    catch: () => unavailable()
  })
  if (!response.ok || !response.body || (url.startsWith("https:") && !response.url.startsWith("https:"))) {
    return yield* unavailable(response.status)
  }
  const reader = response.body.getReader()
  const chunks: Array<Uint8Array> = []
  let size = 0
  while (true) {
    const chunk = yield* Effect.tryPromise({ try: () => reader.read(), catch: () => unavailable(response.status) })
    if (chunk.done) break
    size += chunk.value.length
    if (size > max) {
      yield* Effect.tryPromise({ try: () => reader.cancel(), catch: () => unavailable(response.status) })
      return yield* new CapacityExceeded({
        message: "The release download from " + url + " is larger than " + max + " bytes.",
        available: max
      })
    }
    chunks.push(chunk.value)
  }
  return Buffer.concat(chunks)
})

/**
 * Download and verify the channel's current release.
 * @internal
 */
export const candidate = Effect.fnUntraced(function*(host: Host) {
  const { feed, channel } = host.config
  const signed = (yield* download(feed.replace(/\/$/, "") + "/" + channel + ".json", 1024 * 1024)).toString()
  const release = yield* host.verify(signed)
  if (release.channel !== channel) {
    return yield* new ReleaseRejected({
      message: "The feed served a " + release.channel + " release for the " + channel + " channel.",
      reason: "Channel"
    })
  }
  if (host.active) {
    const reason = upgradeProblem(host.active, release)
    if (reason) return yield* new ReleaseRejected({ message: reason, reason: "Version" })
  }
  return { signed, release }
})
