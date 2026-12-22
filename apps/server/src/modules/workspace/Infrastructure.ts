/**
 * Owner-visible provider selection. Only allowlisted names and diagnostic outcomes leave the server.
 * @stability experimental
 * @since 0.0.1
 */
import { connectValkey } from "@envoyos/cache/CacheConfig"
import { read } from "@envoyos/operations/Diagnostics"
import { externalReports } from "@envoyos/recovery/External"
import { externalStatus } from "@envoyos/search/External"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { Clock, Context, Effect, FileSystem, Layer, Option, Path, Ref } from "effect"

import { InfrastructureSettings, providerOptions } from "../../config/InfrastructureSettings.ts"
import { ProcessingSettings } from "../../config/ProcessingSettings.ts"
import { serviceUsage } from "./ServiceUsage.ts"

// Local processors run these executables. The server image does not ship them.
const executables: Readonly<Record<string, string>> = {
  "SCAN:clamav": "clamscan",
  "OCR:tesseract": "tesseract",
  "PDF:local": "pdftoppm",
  "MEDIA:ffmpeg": "ffmpeg"
}

/**
 * When each provider last passed its check in this process, keyed by `<service>/<provider>`.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class ProviderSuccesses extends Context.Service<ProviderSuccesses, Ref.Ref<Readonly<Record<string, number>>>>()(
  "@envoyos/server/workspace/ProviderSuccesses"
) {
  static readonly layer = Layer.effect(ProviderSuccesses, Ref.make<Readonly<Record<string, number>>>({}))
}

const installed = Effect.fnUntraced(function*(directories: ReadonlyArray<string>, name: string) {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const found = yield* Effect.findFirst(
    directories,
    (directory) => fs.exists(path.join(directory, name)).pipe(Effect.orElseSucceed(() => false))
  )

  return Option.isSome(found)
})

const ping = Effect.scoped(Effect.flatMap(connectValkey, (client) => Effect.andThen(client.ready, client.send("PING"))))

/**
 * The owner's view of the selected providers, their checks and service usage.
 * @internal
 */
export const infrastructure = Effect.gen(function*() {
  const settings = yield* InfrastructureSettings
  const { uploads } = yield* ProcessingSettings
  const successes = yield* ProviderSuccesses
  const configured = (name: string) => settings.configured.has(name)

  const cache = settings.providers.CACHE ?? "memory"
  const mounted = configured("STORAGE_FILE")
  const email = configured("EMAIL_FROM") || configured("RESEND_API_KEY")
  const reports = configured("BACKUP_REPORTS")
  const usage = yield* serviceUsage(configured("TELEGRAM_BOT_TOKEN"))
  const checks = yield* Effect.forEach(providerOptions, ([name, key, providers]) => Effect.gen(function*() {
    const fallback = key === "REALTIME" && cache !== "memory"
      ? "valkey"
      : key === "STORAGE" && mounted
      ? "file"
      : key === "EMAIL" && email
      ? "resend"
      : Object.keys(providers)[0]
    const selected = settings.providers[key] ?? fallback
    // The processors treat an empty scanner or geocoder setting as off.
    const provider = key === "BACKUP"
      ? (reports ? "external" : "off")
      : selected === "" && (key === "SCAN" || key === "GEOCODING")
      ? "off"
      : selected
    if (!Object.hasOwn(providers, provider)) {
      return { name, provider: "Unknown", status: "Invalid", detail: "Check " + key + "_PROVIDER" }
    }
    const row = { name, provider }
    if (provider === "off") return { ...row, status: "Off", detail: "Not enabled" }
    if (key === "BACKUP" && provider === "external") {
      const receipts = yield* externalReports
      const checks = Object.entries(receipts).filter(([key]) => key.endsWith("_status"))
      const points = checks.filter(([key]) => key.endsWith("_snapshot_status"))
      if (points.length && points.every(([, status]) => status === -1)) {
        return { ...row, status: "Pending", detail: "Waiting for the first backup. No verified recovery point yet." }
      }
      const errors = checks.filter(([, status]) => status !== 1)
      return errors.length || !checks.length
        ? { ...row, status: "Incomplete", detail: "Inspect snapshot, repository and restore evidence in Backups" }
        : { ...row, status: "Reported", detail: "Scheduled recovery checks passed" }
    }
    const requirements: ReadonlyArray<string> = Reflect.get(providers, provider)
    const missing = requirements.filter((field) => !field.split("|").some(configured))
    if (missing.length) return { ...row, status: "Incomplete", detail: "Missing " + missing.join(", ") }
    const executable = executables[key + ":" + provider]
    if (executable && !(yield* installed(settings.path, executable))) {
      if ((key === "OCR" || key === "PDF") && !settings.providers[key]) {
        // Upload OCR also renders the first page of PDFs, even if previews are disabled.
        const required = uploads.ocr || (key === "PDF" && uploads.previews)
        if (!required) return { ...row, status: "Off", detail: "Optional processor not installed" }
      }
      return { ...row, status: "Incomplete", detail: "Install " + executable + " on the server" }
    }
    const check = Effect.gen(function*() {
      if (key === "STORAGE") {
        const storage = yield* StorageProvider
        yield* storage.list(storage.locations.includes("primary") ? "primary" : storage.primary, "health/")
        return provider === "local" && !storage.locations.includes("primary")
          ? "Local files readable"
          : "Bucket reachable"
      }
      if (key === "TELEMETRY") {
        yield* Effect.all([read({ kind: "logs" }, "5m"), read({ kind: "search", mode: "all" }, "5m")], {
          concurrency: 2
        })
        return "Logs and traces readable"
      }
      if (key === "SEARCH") return yield* externalStatus
      if (provider === "valkey" || provider === "redis") {
        yield* ping
        return "Broker reachable"
      }
    })
    const outcome = yield* check.pipe(Effect.timeout("4 seconds"), Effect.result)
    if (outcome._tag === "Failure") return { ...row, status: "Unavailable", detail: "Read check failed" }
    if (!outcome.success) return { ...row, status: "Configured", detail: "Configuration only" }
    return { ...row, status: "Connected", detail: outcome.success }
  }), { concurrency: 4 })

  const at = yield* Clock.currentTimeMillis
  const rows = [...usage.rows, ...checks]
  const passed = Object.fromEntries(
    rows
      .filter((row) => row.status === "Connected" || row.status === "Reported")
      .map((row) => [row.name + "/" + row.provider, at])
  )
  const last = yield* Ref.updateAndGet(successes, (current) => ({ ...current, ...passed }))

  return rows.map((row) => ({
    ...row,
    apps: usage.dependents(row.name),
    lastSuccess: last[row.name + "/" + row.provider] ?? null
  }))
})
