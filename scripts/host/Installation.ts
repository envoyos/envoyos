/**
 * Owner choices and the verified release running on a single installation.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, FileSystem, Schema } from "effect"
import { createPublicKey, randomBytes, randomUUID } from "node:crypto"

import { compareVersions, decodeRelease, type Release } from "../distribution/Manifest.ts"

const settings = Schema.Struct({
  domain: Schema.String.check(
    Schema.isMaxLength(245),
    Schema.isPattern(/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/)
  ),
  feed: Schema.String.check(Schema.makeFilter((text) => {
    const url = URL.parse(text)
    if (!url || url.username || url.password || url.search || url.hash) return false
    return url.protocol === "https:" || (url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname))
  })),
  project: Schema.String.check(Schema.isPattern(/^os-[a-f0-9]{16}$/)),
  port: Schema.Int.check(Schema.isBetween({ minimum: 1024, maximum: 65535 })),
  channel: Schema.Literals(["stable", "beta"]),
  mode: Schema.Literals(["notify", "auto"]),
  valkey: Schema.Boolean
})

/** @internal */
export type Settings = typeof settings.Type

const slot = Schema.Struct({
  signed: Schema.String,
  volume: Schema.String.check(Schema.isPattern(/^os-[a-f0-9]{16}-[a-f0-9]{16}$/)),
  enabled: Schema.Array(Schema.String)
})

/** @internal */
export type Slot = typeof slot.Type

const journal = Schema.Struct({ current: slot, previous: Schema.NullOr(slot) })

/** @internal */
export type State = typeof journal.Type

/** @internal */
export const write = Effect.fnUntraced(function*(file: string, value: unknown, mode = 0o600) {
  const fs = yield* FileSystem.FileSystem
  const tmp = ".pending-" + randomUUID()
  yield* fs.writeFileString(tmp, JSON.stringify(value, null, 2) + "\n", { mode, flag: "wx" })
  yield* fs.chmod(tmp, mode)
  yield* fs.rename(tmp, file)
})

/** @internal */
export const initialize = Effect.fnUntraced(function*(input: Omit<Settings, "project"> & { key: string }) {
  const fs = yield* FileSystem.FileSystem
  const { key, ...choices } = input
  const config = yield* Schema.decodeUnknownEffect(settings)({
    ...choices,
    project: "os-" + randomBytes(8).toString("hex")
  })
  const pem = yield* fs.readFileString(key)
  const publicKey = yield* Effect.try(() => createPublicKey(pem))
  if (publicKey.asymmetricKeyType !== "ed25519" || pem.includes("PRIVATE KEY")) {
    return yield* Effect.fail("Supply the publisher's Ed25519 public key.")
  }
  if ((yield* fs.readDirectory(".")).length) {
    return yield* Effect.fail("Run init inside a new, empty installation directory.")
  }
  yield* fs.chmod(".", 0o700)
  yield* fs.makeDirectory("secrets", { mode: 0o700 })
  yield* fs.makeDirectory("control")
  // Only this directory is shared with the non-root server. Its contents never authorize host commands.
  yield* fs.chmod("control", 0o733)
  yield* fs.makeDirectory("releases")
  yield* fs.makeDirectory("backups", { mode: 0o700 })
  for (const name of ["postgres", "runtime", "engine", "migrator", "valkey"]) {
    const file = "secrets/" + name + "_password"
    yield* fs.writeFileString(file, randomBytes(32).toString("hex"), { flag: "wx" })
    yield* fs.chmod(file, 0o444)
  }
  yield* write("secrets/vault", { current: "v1", keys: { v1: randomBytes(32).toString("hex") } })
  yield* fs.chmod("secrets/vault", 0o444)
  yield* fs.writeFileString("providers.env", "TIDE_AUDIT_IP_SALT=" + randomBytes(32).toString("hex") + "\n", {
    mode: 0o600,
    flag: "wx"
  })
  yield* fs.writeFileString("publisher.pem", pem, { flag: "wx" })
  yield* write("installation.json", config)
})

/** @internal */
export const installation = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const config = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(settings))(
    yield* fs.readFileString("installation.json")
  )
  const key = yield* fs.readFileString("publisher.pem")
  const verify = (raw: string) =>
    Effect.try({ try: () => decodeRelease(raw, key), catch: () => "Invalid release signature or manifest." })
  const read = (file: string) =>
    fs.readFileString(file).pipe(Effect.flatMap(Schema.decodeUnknownEffect(Schema.fromJsonString(journal))))
  const state = (yield* fs.exists("state.json")) ? yield* read("state.json") : null
  const validate = Effect.fnUntraced(function*(target: Slot) {
    const release = yield* verify(target.signed)
    const apps = new Set(release.apps.map((a) => a.id))
    if (!target.volume.startsWith(config.project + "-") || target.enabled.some((id) => !apps.has(id))) {
      return yield* Effect.fail("Invalid volume or app selection.")
    }
    return release
  })
  const active = state ? yield* validate(state.current) : null
  return { config, verify, read, state, validate, active }
})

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
