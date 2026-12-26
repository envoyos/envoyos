/**
 * The application host's report, built from the cast: the managed apps, the catalog, the receipts of past requests,
 * the update scan and the provider settings. Preview never reads a live host agent.
 * @stability unstable
 * @since 0.0.1
 */
import type { HostReceipt, HostStatus, Managed } from "@envoyos/protocol/Agent"
import { type Address, hostsFor } from "@envoyos/protocol/Domains"
import { type HostProviders, runtimeDefaults, serviceDefaults } from "@envoyos/protocol/HostProviders"
import type { Candidate, Updates } from "@envoyos/protocol/Updates"
import { platformVersion } from "@envoyos/protocol/Version"
import { InstallationId, OwnerId } from "@envoyos/sdk/Identifiers"

import type { Cast, CastApp } from "../cast.ts"
import { previewId } from "../ids.ts"
import { usesOf } from "./uses.ts"

/**
 * The host report as `installations.agent` serves it.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Host = typeof HostStatus.Type

const minute = 60_000
const hour = 60 * minute
const day = 24 * hour

/**
 * A stable 64-character hex digest of `text`. It stands in for an image or approval digest, so the same release
 * always has the same approval and replay rebuilds it.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const digestOf = (text: string) => {
  let hash = 2166136261
  for (let index = 0; index < text.length; index++) hash = Math.imul(hash ^ text.charCodeAt(index), 16777619)

  return Array.from({ length: 8 }, (_, part) => ((hash ^ (part * 2654435761)) >>> 0).toString(16).padStart(8, "0"))
    .join("")
}

/**
 * The address the workspace serves before any move.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const homeAddress: Address = {
  domain: "example.com",
  subdomain: true,
  wildcard: false,
  transport: "managed",
  target: "203.0.113.10"
}

/**
 * Apps the catalog offers, by slug. An app the cast installed leaves the catalog; uninstalling it brings it back.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const catalogApps = [
  { slug: "tide", name: "Tide", description: "Accounts, people and activity in one timeline." },
  { slug: "drive", name: "Drive", description: "Files with search and sharing." },
  { slug: "photos", name: "Photos", description: "Albums, faces and thumbnails." },
  { slug: "journal", name: "Journal", description: "A private daily journal." },
  { slug: "library", name: "Library", description: "Books, articles and reading notes." },
  { slug: "recipes", name: "Recipes", description: "Recipes, meal plans and shopping lists." },
  { slug: "budget", name: "Budget", description: "Accounts, budgets and monthly reports." }
] as const

/**
 * The publisher fingerprint every catalog app is signed with.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const publisherDigest = digestOf("Studio North")

/**
 * The version an app update moves to.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const nextAppVersion = (version: string) =>
  version.replace(/\.(\d+)\.\d+$/, (_, minor) => "." + (+minor + 1) + ".0")

/**
 * The capabilities every catalog app asks for: the ones it needs, and the ones the owner may leave out.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const catalogCapabilities = {
  required: ["storage.objects.read"],
  optional: [
    "search.documents.write",
    "connections.list",
    "connections.execute",
    "intelligence.use",
    "notifications.send"
  ]
}

/**
 * The catalog rows for the apps not installed. As on the host, an app that uses other apps needs a review.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const catalogOf = (installed: ReadonlyArray<string>): Host["catalog"] =>
  catalogApps.filter((app) => !installed.includes(app.slug)).map((app) => ({
    slug: app.slug,
    name: app.name,
    version: "1.0.0",
    description: app.description,
    publisher: publisherDigest,
    ...!Object.hasOwn(usesOf, app.slug) &&
      { install: { digest: digestOf(app.slug + "@1.0.0"), ...catalogCapabilities } }
  }))

/**
 * The host's view of one installed app.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const managedOf = (
  app: Pick<CastApp, "id" | "slug" | "healthy" | "status">,
  version: string,
  index: number
): typeof Managed.Type => ({
  id: InstallationId.make(app.id),
  slug: app.slug,
  revision: 2,
  healthy: app.healthy,
  running: app.status === "active",
  paused: app.status === "disabled",
  status: app.status === "active" ? (app.healthy ? "running" : "unhealthy") : app.status,
  version,
  origin: "https://" + app.slug + "." + homeAddress.domain,
  exportUntil: 0,
  fields: [],
  configured: [],
  cpu: app.status === "active" ? (0.2 + (index % 5) * 0.35).toFixed(2) + "%" : "",
  memory: app.status === "active" ? 64 + (index % 6) * 24 + "MiB / 512MiB" : "",
  databaseBytes: 8_388_608 + index * 2_097_152
})

/**
 * A receipt for a request the host finished or is still running.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const receiptOf = (
  cast: Cast,
  index: number,
  at: number,
  action: string,
  message: string,
  phase: typeof HostReceipt.Type["phase"] = "complete"
): typeof HostReceipt.Type => ({
  id: previewId("receipt", index),
  owner: OwnerId.make(cast.owner.id),
  at,
  action,
  message,
  phase,
  claimed: false
})

const providersOf = (cast: Cast, now: number): typeof HostProviders.Type => {
  if (cast.scenario === "fresh") {
    return { revision: 0, r2: "environment", telegram: "environment", axiom: "environment" }
  }

  const changed = { configured: true, changedAt: now - 9 * day }

  return {
    revision: 2,
    r2: "managed",
    backup: "managed",
    telegram: "managed",
    axiom: cast.scenario === "setup" ? "environment" : "managed",
    files: { bucket: "envoyos-files", endpoint: "", region: "auto", prefix: "primary/" },
    archive: { bucket: "envoyos-archive", endpoint: "", region: "auto", prefix: "recovery/", retentionDays: 30 },
    runtime: runtimeDefaults,
    services: serviceDefaults,
    credentials: {
      r2: changed,
      backup: changed,
      telegram: changed,
      axiom: { configured: cast.scenario !== "setup", changedAt: now - 9 * day }
    },
    history: [
      {
        operation: previewId("operation", 2),
        at: now - 9 * day,
        revision: 2,
        changes: ["Store files in envoyos-files"],
        restart: true,
        edge: false,
        provider: "r2"
      },
      {
        operation: previewId("operation", 1),
        at: now - 12 * day,
        revision: 1,
        changes: ["Send notifications through Telegram"],
        restart: false,
        edge: false,
        provider: "telegram"
      }
    ]
  }
}

/**
 * The update candidate for one installed app.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const candidateOf = (app: typeof Managed.Type): typeof Candidate.Type => {
  const version = nextAppVersion(app.version)

  return {
    slug: app.slug,
    id: app.id,
    revision: app.revision,
    current: app.version,
    version,
    source: app.slug,
    digest: digestOf(app.slug + "@" + version),
    notes: "Faster sync and smaller images.",
    grants: [],
    required: [],
    removed: [],
    blocked: null,
    automatic: true,
    minimum: app.version,
    maximum: version
  }
}

/**
 * The update scan with one candidate per app in `pending`. Its approval names the exact set, so a changed set needs a
 * new approval.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const updatesOf = (
  managed: ReadonlyArray<typeof Managed.Type>,
  pending: ReadonlyArray<string>,
  at: number,
  previous?: typeof Updates.Type
): typeof Updates.Type => {
  const items = managed.filter((app) => pending.includes(app.slug)).map(candidateOf)

  return {
    format: 1,
    policy: previous?.policy ?? { mode: "patch", zone: "UTC", hour: 3, frequency: 24, overrides: [] },
    at,
    platform: platformVersion,
    approval: digestOf(items.map((item) => item.digest).join()),
    scheduled: previous?.scheduled ?? false,
    items,
    errors: previous?.errors ?? [],
    failures: previous?.failures ?? []
  }
}

const historyOf = (cast: Cast, now: number): ReadonlyArray<typeof HostReceipt.Type> => {
  const apps = cast.platform.apps
  const installs = apps.map((app, index) =>
    receiptOf(cast, index, now - (apps.length - index) * day, "apply", "Installed " + app.name + ".")
  )
  if (cast.scenario !== "heavy") return [...installs].reverse()

  const checks = Array.from({ length: 40 }, (_, index) =>
    receiptOf(
      cast,
      100 + index,
      now - (index + 1) * 6 * hour,
      index % 3 === 0 ? "scan" : "restart",
      index % 3 === 0 ? "Checked for app updates." : "Restarted " + apps[index % apps.length].name + "."
    ))

  return [...checks, ...[...installs].reverse()]
}

// Which apps have an update waiting when the scenario starts.
const waiting: Record<Cast["scenario"], ReadonlyArray<string>> = {
  fresh: [],
  setup: [],
  household: ["drive"],
  heavy: ["drive", "photos", "app-2", "app-5", "app-8", "app-11"]
}

/**
 * Build the host report of `cast` at `now`.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const hostOf = (cast: Cast, now: number): Host => {
  const managed = cast.platform.apps.map((app, index) => managedOf(app, "1.0.0", index))
  const slugs = cast.platform.apps.map((app) => app.slug)

  return {
    at: now,
    offline: false,
    checkedAt: now,
    domain: homeAddress.domain,
    // A fresh install's agent has not reported how it was installed, so the setup guide asks the owner.
    ...cast.scenario === "fresh" ? {} : {
      setup: { method: "portable", routing: "explicit", hosts: hostsFor(homeAddress, slugs) }
    },
    capacity: 64,
    review: null,
    managed,
    history: historyOf(cast, now),
    catalog: catalogOf(slugs),
    providers: providersOf(cast, now),
    ...cast.scenario === "fresh" ? {} : {
      kit: { required: false, savedAt: now - 3 * day },
      updates: updatesOf(managed, waiting[cast.scenario], now - 40 * minute)
    }
  }
}
