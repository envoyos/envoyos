/**
 * Keep the active slot until its replacement is healthy. Migration and restore operate on fresh volumes.
 * @stability unstable
 * @since 0.0.1
 */
import { releaseAction, releaseStatus } from "@envoyos/protocol/Installation"
import { Clock, Console, Effect, FileSystem, Schema } from "effect"

import { constants, open } from "node:fs/promises"

import { candidate, type Host, installation, type Slot, upgradeProblem, write } from "./Installation.ts"
import { capacity, freshVolume, restored, restorePoint, snapshot } from "./Recovery.ts"
import { runtime } from "./Runtime.ts"

type Request = typeof releaseAction.Type

const publish = Effect.fnUntraced(function*(message: string) {
  const host = yield* installation
  if (!host.active || !host.state) return
  const fs = yield* FileSystem.FileSystem
  const last = (yield* fs.exists("checked.json")) ?
    yield* fs.readFileString("checked.json").pipe(
      Effect.flatMap(
        Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Struct({ signed: Schema.String, at: Schema.Number })))
      )
    ) :
    null
  const next = last ? yield* host.verify(last.signed) : null
  const available = next && next.channel === host.config.channel && next.version !== host.active.version &&
      !upgradeProblem(host.active, next)
    ? next
    : null
  const enabled = host.state.current.enabled
  const status = yield* Schema.decodeUnknownEffect(releaseStatus)({
    channel: host.config.channel,
    mode: host.config.mode,
    version: host.active.version,
    available: available?.version ?? null,
    checkedAt: last?.at ?? null,
    result: message,
    migrations: available ? available.migrations.length - host.active.migrations.length : 0,
    notes: available ? "Included apps: " + available.apps.map((a) => a.name).join(", ") : "",
    apps: host.active.apps.map((app) => ({ ...app, enabled: enabled.includes(app.id) }))
  })
  yield* write("control/status.json", status, 0o644)
  const link = ".osctl-next"
  yield* fs.remove(link, { force: true })
  yield* fs.symlink("releases/" + host.active.installer.sha256 + "/scripts/dist/osctl.mjs", link)
  yield* fs.rename(link, "osctl")
})

const check = Effect.fnUntraced(function*(host: Host) {
  const next = yield* candidate(host)
  yield* write("checked.json", { signed: next.signed, at: yield* Clock.currentTimeMillis })
  const release = next.release
  yield* Console.log(JSON.stringify(
    {
      installed: host.active?.version ?? null,
      version: release.version,
      channel: release.channel,
      migrations: release.migrations.slice(host.active?.migrations.length ?? 0),
      apps: release.apps.map((a) => ({ ...a, enabled: host.state?.current.enabled.includes(a.id) ?? false })),
      revision: release.revision,
      images: release.images
    },
    null,
    2
  ))
  yield* publish("Checked for updates.")
  return next
})

const launch = Effect.fnUntraced(function*(host: Host, target: Slot, restoreId?: string) {
  const db = yield* runtime(host, target)
  yield* db.prepare
  if (!host.state) {
    if (restoreId) {
      const copy = yield* restored(host, restoreId, target)
      yield* copy.db.start
      yield* write("state.json", { current: copy.current, previous: null })
    } else {
      yield* db.up("postgres")
      yield* db.compose("run", "--rm", "-T", "provision")
      yield* db.migrate
      yield* db.start
      yield* write("state.json", { current: target, previous: null })
    }
    return
  }
  const state = host.state
  const before = yield* runtime(host, state.current)
  yield* capacity(before)
  yield* Effect.gen(function*() {
    yield* before.stop
    const backup = yield* snapshot(before, state)
    const copy = yield* restored(host, restoreId ?? backup, target)
    if (!restoreId) yield* copy.db.migrate
    yield* copy.db.start
    yield* write("state.json", { current: copy.current, previous: state.current })
  }).pipe(Effect.onError(() => before.start.pipe(Effect.orDie)))
})

const deploy = Effect.fnUntraced(function*(host: Host, expected?: string) {
  const next = yield* check(host)
  if (expected && expected !== next.release.version) {
    return yield* Effect.fail("Channel changed. Review the new release before applying.")
  }
  if (host.active?.version === next.release.version) return
  const enabled = host.state?.current.enabled ?? []
  if (enabled.some((id) => !next.release.apps.some((a) => a.id === id))) {
    return yield* Effect.fail("Disable removed applications before upgrading.")
  }
  yield* launch(host, { signed: next.signed, enabled, volume: freshVolume(host) })
  yield* publish("Installed " + next.release.version + ".")
})

const select = Effect.fnUntraced(function*(host: Host, app: string, enable: boolean) {
  if (!host.state || !host.active?.apps.some((entry) => entry.id === app)) {
    return yield* Effect.fail("Unknown application.")
  }
  const state = host.state
  const enabled = new Set(state.current.enabled)
  if (enable === enabled.has(app)) return yield* Effect.fail("Application already in requested state.")
  if (enable) enabled.add(app)
  else enabled.delete(app)
  const current = { ...state.current, enabled: Array.from(enabled) }
  const before = yield* runtime(host, state.current)
  const after = yield* runtime(host, current)
  yield* after.start.pipe(Effect.onError(() => before.start.pipe(Effect.orDie)))
  yield* write("state.json", { ...state, current })
  yield* publish(app + (enable ? " enabled." : " disabled."))
})

/** @internal */
export type Action = Request | {
  action: "plan" | "deploy" | "doctor" | "backup" | "rollback" | "list" | "stop" | "start" | "bootstrap"
} | { action: "restore"; id: string }

/** @internal */
export const operate = Effect.fnUntraced(function*(host: Host, request: Action) {
  switch (request.action) {
    case "check":
      yield* check(host)
      return
    case "deploy":
      if (host.state) return yield* Effect.fail("Already installed. Use update plan or start.")
      return yield* deploy(host)
    case "restore":
      yield* launch(host, yield* restorePoint(host, request.id), request.id)
      return yield* publish("Restored " + request.id + ".")
  }
  if (!host.state || !host.active) return yield* Effect.fail("Run deploy first.")
  const state = host.state
  const current = state.current
  switch (request.action) {
    case "apply":
      return yield* deploy(host, request.version)
    case "enable":
    case "disable":
      return yield* select(host, request.app, request.action === "enable")
    case "list":
      return yield* Console.table(host.active.apps.map((a) => ({ ...a, enabled: current.enabled.includes(a.id) })))
  }
  const db = yield* runtime(host, current)
  switch (request.action) {
    case "plan": {
      const next = yield* check(host)
      yield* capacity(db)
      const removed = current.enabled.filter((id) => !next.release.apps.some((a) => a.id === id))
      if (removed.length) return yield* Effect.fail("Disable before upgrading: " + removed.join(", "))
      return yield* Console.log("Migration history and disk capacity verified. New applications stay disabled.")
    }
    case "rollback": {
      if (!state.previous) return yield* Effect.fail("No previous release.")
      const prior = yield* host.validate(state.previous)
      if (JSON.stringify(prior.migrations) !== JSON.stringify(host.active.migrations)) {
        return yield* Effect.fail("Schema history differs. Explicit restore required.")
      }
      const target = {
        ...state.previous,
        volume: current.volume,
        enabled: current.enabled.filter((id) => prior.apps.some((a) => a.id === id))
      }
      const old = yield* runtime(host, target)
      yield* old.start.pipe(Effect.onError(() => db.start.pipe(Effect.orDie)))
      yield* write("state.json", { current: target, previous: current })
      return yield* publish("Rolled back to " + prior.version + ".")
    }
    case "backup":
      yield* capacity(db)
      yield* db.stop.pipe(Effect.andThen(snapshot(db, state)), Effect.ensuring(db.start.pipe(Effect.orDie)))
      return
    case "stop":
      return yield* db.compose("stop")
    case "start":
      yield* db.start
      return yield* publish("Started.")
    case "bootstrap":
      return yield* db.compose("exec", "-T", "server", "node", "apps/server/dist/Bootstrap.js")
    case "doctor": {
      yield* db.compose("config", "--quiet")
      yield* db.compose("ps")
      yield* db.compose("exec", "-T", "server", "node", "apps/server/dist/Healthcheck.js")
      yield* db.compose(
        "exec",
        "-T",
        "edge",
        "wget",
        "-q",
        "-O",
        "/dev/null",
        "--header",
        "Host: " + host.config.domain,
        "http://127.0.0.1:8080/auth"
      )
      return yield* Console.log("Healthy", host.active.version, host.config.domain)
    }
  }
})

/** @internal */
export const tick = Effect.gen(function*() {
  const host = yield* installation
  if (!host.state) return yield* Effect.fail("Run deploy first.")
  const fs = yield* FileSystem.FileSystem
  const file = "control/request.json"
  if (yield* fs.exists(file)) {
    const handle = Effect.gen(function*() {
      // Keep the queue occupied until completion and inspect the same inode we read.
      const raw = yield* Effect.tryPromise(async () => {
        const fd = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
        try {
          const info = await fd.stat()
          if (!info.isFile() || info.size > 2048) throw new Error("Invalid host request.")
          const buffer = Buffer.alloc(2049)
          const { bytesRead } = await fd.read(buffer)
          if (bytesRead !== info.size) throw new Error("Host request changed.")
          return buffer.toString("utf8", 0, bytesRead)
        } finally {
          await fd.close()
        }
      })
      const request = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(releaseAction))(raw)
      yield* operate(host, request)
    })
    yield* handle.pipe(
      Effect.onError(() => publish("Request failed. Check the host logs.").pipe(Effect.orDie)),
      Effect.ensuring(fs.remove(file, { force: true }).pipe(Effect.orDie))
    )
    return
  }
  const last = (yield* fs.exists("checked.json")) ? yield* fs.stat("checked.json") : null
  const now = yield* Clock.currentTimeMillis
  if (last?.mtime._tag === "Some" && now - last.mtime.value.getTime() < 6 * 3600000) return
  if (host.config.mode === "auto") yield* deploy(host)
  else yield* check(host)
})
