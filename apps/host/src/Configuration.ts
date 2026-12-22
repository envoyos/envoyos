/**
 * The edited .env is desired state. Use the last healthy inputs for maintenance and rollback.
 * @stability unstable
 * @since 0.0.1
 */
import { brandingKeys } from "@envoyos/protocol/Branding"
import { ProviderFile } from "@envoyos/protocol/HostProviders"
import { Console, Effect, FileSystem, Redacted, Schema } from "effect"

import {
  composeSettings,
  initialEnvironment,
  readEnvironment,
  resolveEnvironment,
  validateEnvironment
} from "./Environment.ts"
import { HostPrecondition, HostStateInvalid, HostUsage, ReviewChanged } from "./HostError.ts"
import type { Host } from "./Installation.ts"
import { runtime } from "./Runtime.ts"
import { write } from "./StateFile.ts"

/**
 * An example installation environment file.
 * @internal
 */
export function example(full: boolean, app: string) {
  const initial = initialEnvironment({
    domain: "example.org",
    feed: "https://example.org/channels",
    channel: "stable",
    mode: "notify",
    port: 8080,
    valkey: false
  })
  const all = brandingKeys()

  if (app) {
    const prefix = app.toUpperCase().replaceAll("-", "_") + "_"
    const keys = all.filter((key) => key.startsWith(prefix))
    if (
      !keys.length || !["home", "auth", "console", "share"].includes(app)
    ) {
      return Effect.fail(new HostUsage({ message: "Unknown app " + app + ". Use home, auth, console or share." }))
    }

    return Console.log(keys.map((key) => "# " + key + "=").join("\n"))
  }

  const optional = full
    ? [
      "OWNER_SETUP_MODE",
      "OS_HTTPS",
      "OS_HTTPS_APPS",
      ...Object.keys(composeSettings),
      ...all.filter((key) => key !== "OS_DOMAIN")
    ]
    : ["OS_NAME", "OS_ICON"]

  return Console.log(initial + optional.map((key) => "# " + key + "=").join("\n"))
}

/**
 * Save the installation's project and environment values.
 * @internal
 */
export const saveEnvironment = (host: Host) => write("state/installation.json", {
  project: host.config.project,
  values: Redacted.value(host.source)
})

/**
 * Resolve the environment file into a host, refusing a domain change after install.
 * @internal
 */
export const prepared = Effect.fnUntraced(function*(host: Host, input?: string) {
  const source = yield* validateEnvironment(yield* readEnvironment(".", input))
  const next = yield* resolveEnvironment(host.config.project, source)
  if (host.state && next.config.domain !== host.config.domain) {
    return yield* new HostStateInvalid({
      message: "Change OS_DOMAIN in Console Settings so the new address can be verified.",
      file: ".env"
    })
  }

  if (host.state && next.home !== host.home) {
    return yield* new HostStateInvalid({
      message: "Change OS_HOME_SUBDOMAIN in Console Settings so the new address can be verified.",
      file: ".env"
    })
  }

  if (host.state && !!next.httpsHosts.length !== !!host.httpsHosts.length) {
    return yield* new HostStateInvalid({
      message: "Choose managed or external HTTPS at installation. Keep the current proxy mode.",
      file: ".env"
    })
  }

  return { ...host, ...next }
})

const changes = (host: Host, next: Host) => {
  const before = host.state ? Redacted.value(host.source) : {}
  const after = Redacted.value(next.source)
  const keys = new Set([...Object.keys(before), ...Object.keys(after)])

  return [...keys].filter((key) => before[key] !== after[key]).sort()
}

/**
 * Validate, plan or apply changes to the installation environment.
 * @internal
 */
export const configure = Effect.fnUntraced(
  function*(host: Host, mode: "validate" | "plan" | "apply") {
    const fs = yield* FileSystem.FileSystem
    const readInput = fs.readFileString(".env").pipe(
      Effect.mapError(() => new HostStateInvalid({ message: "Cannot read .env.", file: ".env" }))
    )
    const input = yield* readInput
    const desired = yield* prepared(host, input)
    const changed = changes(host, desired)

    const active = "state/providers/settings.json"
    const unreadable = new HostStateInvalid({ message: "The provider settings are unreadable.", file: active })
    if (host.state && (yield* fs.exists(active).pipe(Effect.mapError(() => unreadable)))) {
      const { status } = yield* fs.readFileString(active).pipe(
        Effect.flatMap(Schema.decodeUnknownEffect(Schema.fromJsonString(ProviderFile))),
        Effect.mapError(() => unreadable)
      )
      const shadowed = changed.filter((key) =>
        /^RATE_LIMIT_(WEBHOOKS|INSTALLED|MCP)_RPM$/.test(key) ||
        (status.r2 !== "environment" &&
          /^(STORAGE_(ACCESS_KEY_ID|SECRET_ACCESS_KEY|ENDPOINT|PROVIDER|FILE|BUCKET)|S3_SECRET)$/.test(key)) ||
        (status.telegram !== "environment" && key.startsWith("TELEGRAM_")) ||
        (status.axiom !== "environment" &&
          /^(AXIOM_(DOMAIN|READ_TOKEN|LOGS|TRACES|METRICS|DIRECT_TOKEN)|TELEMETRY_(ENDPOINT|PROVIDER))$/.test(key))
      )
      if (shadowed.length) {
        return yield* new HostStateInvalid({
          message: "Change " + shadowed.join(", ") + " in Console Settings, not in .env.",
          file: ".env"
        })
      }
    }
    if (mode === "validate") return yield* Console.log("Valid host settings and branding.")
    if (mode === "plan") {
      if (changed.length === 0) return yield* Console.log("No changes.")
      yield* Console.log("Changed settings:", changed.join(", "))
      if (changed.some((key) => key.startsWith("STORAGE_"))) {
        yield* Console.log("Verify your files before switching storage. Applying settings does not migrate objects.")
      }
      return yield* Console.log(host.state ? "Apply may restart services." : "Run deploy to install.")
    }

    if (!host.state) {
      return yield* new HostPrecondition({
        message: "This installation is not deployed yet.",
        next: "Run envoyos deploy."
      })
    }
    const before = yield* runtime(host, host.state.current)
    const after = yield* runtime(desired, host.state.current)
    yield* after.compose(["config", "--quiet"])

    yield* Effect.gen(function*() {
      yield* after.start
      if ((yield* readInput) !== input) {
        return yield* new ReviewChanged({ message: ".env changed during apply. Review it and apply again." })
      }
      yield* after.compose(["exec", "-T", "agent", "node", "/opt/agent.mjs", "invalidate-kit"])
      yield* saveEnvironment(desired)
    }).pipe(Effect.onError(() => before.start.pipe(Effect.orDie)))
  }
)
