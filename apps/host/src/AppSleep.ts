/**
 * Stop idle background-only apps and start them again when work is due. The `sleeping` marker beside an app's state
 * holds the `wakeAt` time Core last reported. The `stopped` marker still means the owner paused the app.
 * @stability unstable
 * @since 0.0.1
 */
import type { Work } from "@envoyos/applications/Deployment"
import { Clock, Effect, FileSystem } from "effect"

import { type Deployment, runCompose } from "./AppCompose.ts"
import type { OperatorHost } from "./AppOperator.ts"
import { start } from "./AppStartup.ts"
import { active } from "./AppState.ts"
import { HostStateInvalid } from "./HostError.ts"
import { writeText } from "./Installation.ts"
import { withAgentSlot } from "./PlatformGuard.ts"

// Work due this soon keeps an app awake, so a sleep never lands just before a known run.
const awakeBefore = 120000

// Start this far ahead of `wakeAt`, so the worker is claiming when the run falls due.
const wakeLead = 5000

const unreadable = (file: string) =>
  new HostStateInvalid({ message: "Cannot read " + file + " in the installation directory.", file })

const unwritable = (file: string) =>
  new HostStateInvalid({ message: "Cannot remove " + file + " in the installation directory.", file })

// Sleep markers sit in the installation directory, so a failure to read or remove one is a state problem.
const markers = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem

  return {
    exists: (file: string) => fs.exists(file).pipe(Effect.mapError(() => unreadable(file))),
    read: (file: string) => fs.readFileString(file).pipe(Effect.mapError(() => unreadable(file))),
    list: (directory: string) => fs.readDirectory(directory).pipe(Effect.mapError(() => unreadable(directory))),
    remove: (file: string, options?: { readonly force?: boolean }) =>
      fs.remove(file, options).pipe(Effect.mapError(() => unwritable(file)))
  }
})

/**
 * Apply the sleep policy to one active, unpaused installation during a refresh and report whether it now sleeps.
 * `eligible` covers `sleeps(manifest)` and any running export. An eligible app sleeps when it is running, nothing
 * executes, no run is due within two minutes and it was last busy `idleMinutes` ago. A sleeping app that something
 * else started again is awake. `busy-at` starts at the first refresh that sees the app.
 * @internal
 */
export const settle = Effect.fnUntraced(function*(
  path: string,
  dir: string,
  app: Deployment,
  options: {
    readonly eligible: boolean
    readonly running: boolean
    readonly work: Work
    readonly idleMinutes?: number | undefined
  }
) {
  const fs = yield* markers
  const { eligible, running, work } = options
  const marker = path + "/sleeping"
  const busyAt = path + "/busy-at"
  const now = yield* Clock.currentTimeMillis
  const wakeAt = String(work.wakeAt ?? "")

  if (yield* fs.exists(marker)) {
    if (eligible && !running) {
      if ((yield* fs.read(marker)) !== wakeAt) yield* writeText(marker, wakeAt)
      return true
    }

    yield* fs.remove(marker)
    yield* writeText(busyAt, String(now))
    return false
  }

  if (!eligible || !running) return false

  if (work.busy || (work.wakeAt !== null && work.wakeAt <= now) || !(yield* fs.exists(busyAt))) {
    yield* writeText(busyAt, String(now))
    return false
  }

  const idle = now - Number(yield* fs.read(busyAt))
  if ((work.wakeAt !== null && work.wakeAt - now <= awakeBefore) || idle < (options.idleMinutes ?? 10) * 60000) {
    return false
  }

  // Mark first, so a wake marker that lands while Compose stops the app still finds a sleeping app.
  yield* writeText(marker, wakeAt)
  yield* runCompose(dir, app, "stop")

  return true
})

/**
 * Start each sleeping app that has a `wake-<installation>` marker in `inbox` or a `wakeAt` within five seconds, then
 * delete the markers. A paused app loses its sleeping marker and stays stopped. `connect` runs only when an app wakes.
 * A failed start leaves the app stopped and awake, so the next refresh reports it unhealthy and retries it.
 * @internal
 */
export const wakeSleeping = Effect.fnUntraced(function*<E, R>(
  root: string,
  inbox: string,
  connect: Effect.Effect<OperatorHost, E, R>
) {
  const fs = yield* markers
  const now = yield* Clock.currentTimeMillis
  const requests = (yield* fs.list(inbox)).filter((name) => name.startsWith("wake-"))
  const woken = new Set(requests.map((name) => name.slice("wake-".length)))
  const due: Array<string> = []

  for (const id of (yield* fs.exists(root)) ? yield* fs.list(root) : []) {
    const marker = root + "/" + id + "/sleeping"
    if (!(yield* fs.exists(marker))) continue

    const wakeAt = Number((yield* fs.read(marker)) || Infinity)
    if (woken.has(id) || now >= wakeAt - wakeLead) due.push(id)
  }

  if (!due.length && !requests.length) return

  yield* withAgentSlot(Effect.gen(function*() {
    let host: OperatorHost | undefined

    for (const id of due) {
      const path = root + "/" + id
      const current = yield* active(path)

      yield* fs.remove(path + "/sleeping")
      if (!current || (yield* fs.exists(path + "/stopped"))) continue

      yield* writeText(path + "/busy-at", String(now))
      host ??= yield* connect
      yield* start(host, current.dir, current.app).pipe(
        Effect.catch(() => Effect.logWarning("Could not wake application " + current.app.slug))
      )
    }

    for (const name of requests) yield* fs.remove(inbox + "/" + name, { force: true })
  }))
})
