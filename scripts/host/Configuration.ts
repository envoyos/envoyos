/**
 * The edited .env is desired state. Use the last healthy inputs for maintenance and rollback.
 * @stability unstable
 * @since 0.0.1
 */
import { registeredProducts } from "@envoyos/protocol/Application"
import { brandingKeys } from "@envoyos/protocol/Branding"
import { Console, Effect, FileSystem, Redacted } from "effect"

import type { Release } from "../distribution/Manifest.ts"
import {
  initialEnvironment,
  readEnvironment,
  resolveEnvironment,
  validateEnvironment,
  withApps
} from "./Environment.ts"
import { type Host, write, writeText } from "./Installation.ts"
import { runtime } from "./Runtime.ts"

/** @internal */
export function example(full: boolean, app: string) {
  const initial = initialEnvironment({
    domain: "example.org",
    feed: "https://example.org/channels",
    channel: "stable",
    mode: "notify",
    port: 8080,
    valkey: false
  })
  const all = brandingKeys(registeredProducts.map((item) => item.id))

  if (app) {
    const prefix = app.toUpperCase().replaceAll("-", "_") + "_"
    const keys = all.filter((key) => key.startsWith(prefix))
    if (
      !keys.length || !["home", "auth", "console", "share", ...registeredProducts.map((item) => item.id)].includes(app)
    ) {
      return Effect.fail("Unknown app " + app)
    }

    return Console.log(keys.map((key) => "# " + key + "=").join("\n"))
  }

  const optional = full ? all.filter((key) => key !== "OS_DOMAIN" && key !== "OS_APPS") : ["OS_NAME", "OS_ICON"]

  return Console.log(initial + optional.map((key) => "# " + key + "=").join("\n"))
}

/** @internal */
export const saveEnvironment = (host: Host) => write("state/installation.json", {
  project: host.config.project,
  values: Redacted.value(host.source)
})

/** @internal */
export const prepared = Effect.fnUntraced(function*(host: Host, apps: Release["apps"], input?: string) {
  const source = yield* validateEnvironment(yield* readEnvironment(".", input), apps)
  const next = yield* resolveEnvironment(host.config.project, source)
  if (host.state && next.config.domain !== host.config.domain) {
    return yield* Effect.fail("OS_DOMAIN is permanent. Existing passkeys depend on this domain.")
  }

  return { ...host, ...next }
})

const changes = (host: Host, next: Host) => {
  const before = host.state ? Redacted.value(host.source) : {}
  const after = Redacted.value(next.source)
  const keys = new Set([...Object.keys(before), ...Object.keys(after)])

  return [...keys].filter((key) => before[key] !== after[key]).sort()
}

/** @internal */
export const configure = Effect.fnUntraced(
  function*(host: Host, mode: "validate" | "plan" | "apply", toggle?: { app: string; enable: boolean }) {
    const fs = yield* FileSystem.FileSystem
    const apps = host.active?.apps ?? registeredProducts
    const input = yield* fs.readFileString(".env")
    const desired = yield* prepared(host, apps, input)
    const changed = changes(host, desired)

    if (mode === "validate") return yield* Console.log("Valid host settings, branding and application selection.")
    if (mode === "plan") {
      yield* Console.log("Enabled applications:", desired.enabled.join(", ") || "none")
      if (changed.length === 0) return yield* Console.log("No changes.")
      yield* Console.log("Changed settings:", changed.join(", "))
      if (changed.some((key) => key.startsWith("STORAGE_"))) {
        yield* Console.log("Verify your files before switching storage. Applying settings does not migrate objects.")
      }
      return yield* Console.log(host.state ? "Apply may restart services." : "Run deploy to install.")
    }

    if (!host.state) return yield* Effect.fail("Run deploy first.")
    if (toggle && changed.length) return yield* Effect.fail("Apply pending changes with config apply first.")

    const enabled = new Set(host.enabled)
    if (toggle) {
      if (!apps.some((app) => app.id === toggle.app)) return yield* Effect.fail("Unknown application.")
      if (enabled.has(toggle.app) === toggle.enable) {
        return yield* Effect.fail("Application already in requested state.")
      }
      if (toggle.enable) enabled.add(toggle.app)
      else enabled.delete(toggle.app)
    }

    const edited = toggle ? withApps(input, [...enabled]) : input
    const target = toggle ? yield* prepared(host, apps, edited) : desired
    const before = yield* runtime(host, host.state.current)
    const after = yield* runtime(target, host.state.current)
    yield* after.compose("config", "--quiet")

    yield* Effect.gen(function*() {
      yield* after.start
      if ((yield* fs.readFileString(".env")) !== input) return yield* Effect.fail(".env changed during apply.")
      if (toggle) yield* writeText(".env", edited)
      yield* saveEnvironment(target)
    }).pipe(Effect.onError(() => before.start.pipe(Effect.orDie)))
  }
)
