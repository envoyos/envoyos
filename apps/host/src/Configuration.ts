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
import { type Host, write } from "./Installation.ts"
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
  const all = brandingKeys()

  if (app) {
    const prefix = app.toUpperCase().replaceAll("-", "_") + "_"
    const keys = all.filter((key) => key.startsWith(prefix))
    if (
      !keys.length || !["home", "auth", "console", "share"].includes(app)
    ) {
      return Effect.fail("Unknown app " + app)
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

/** @internal */
export const saveEnvironment = (host: Host) => write("state/installation.json", {
  project: host.config.project,
  values: Redacted.value(host.source)
})

/** @internal */
export const prepared = Effect.fnUntraced(function*(host: Host, input?: string) {
  const source = yield* validateEnvironment(yield* readEnvironment(".", input))
  const next = yield* resolveEnvironment(host.config.project, source)
  if (host.state && next.config.domain !== host.config.domain) {
    return yield* Effect.fail("Change OS_DOMAIN in Console Settings so the new address can be verified.")
  }

  if (host.state && next.home !== host.home) {
    return yield* Effect.fail("Change OS_HOME_SUBDOMAIN in Console Settings so the new address can be verified.")
  }

  if (host.state && !!next.httpsHosts.length !== !!host.httpsHosts.length) {
    return yield* Effect.fail("Choose managed or external HTTPS at installation. Keep the current proxy mode.")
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
  function*(host: Host, mode: "validate" | "plan" | "apply") {
    const fs = yield* FileSystem.FileSystem
    const input = yield* fs.readFileString(".env")
    const desired = yield* prepared(host, input)
    const changed = changes(host, desired)

    const active = "state/providers/settings.json"
    if (host.state && (yield* fs.exists(active))) {
      const { status } = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(ProviderFile))(
        yield* fs.readFileString(active)
      )
      const shadowed = changed.filter((key) =>
        /^RATE_LIMIT_(WEBHOOKS|INSTALLED|MCP)_RPM$/.test(key) ||
        (status.r2 !== "environment" &&
          /^(STORAGE_(ACCESS_KEY_ID|SECRET_ACCESS_KEY|ENDPOINT|PROVIDER|FILE|BUCKET)|S3_SECRET)$/.test(key)) ||
        (status.telegram !== "environment" && key.startsWith("TELEGRAM_")) ||
        (status.axiom !== "environment" &&
          /^(AXIOM_(DOMAIN|READ_TOKEN|LOGS|TRACES|METRICS|DIRECT_TOKEN)|TELEMETRY_(ENDPOINT|PROVIDER))$/.test(key))
      )
      if (shadowed.length) return yield* Effect.fail("Managed in Console Settings: " + shadowed.join(", "))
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

    if (!host.state) return yield* Effect.fail("Run deploy first.")
    const before = yield* runtime(host, host.state.current)
    const after = yield* runtime(desired, host.state.current)
    yield* after.compose(["config", "--quiet"])

    yield* Effect.gen(function*() {
      yield* after.start
      if ((yield* fs.readFileString(".env")) !== input) return yield* Effect.fail(".env changed during apply.")
      yield* after.compose(["exec", "-T", "agent", "node", "/opt/agent.mjs", "invalidate-kit"])
      yield* saveEnvironment(desired)
    }).pipe(Effect.onError(() => before.start.pipe(Effect.orDie)))
  }
)
