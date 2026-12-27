/**
 * The platform slice: the release, the installations and their audit, the host report, the platform update, worker
 * machines, workloads and shared services. Every record derives from the cast, so other slices name the same apps.
 * @stability unstable
 * @since 0.0.1
 */
import type { AppLink, History, Installed } from "@envoyos/api/Installations"
import type { Application } from "@envoyos/protocol/Application"
import type { HostProviders } from "@envoyos/protocol/HostProviders"
import { platformVersion } from "@envoyos/protocol/Version"
import { DeviceId, InstallationId, RunId } from "@envoyos/sdk/Identifiers"

import type { Cast, CastApp } from "../cast.ts"
import { previewId } from "../ids.ts"
import type { Served } from "../served.ts"
import { dashboards } from "./dashboards.ts"
import { catalogCapabilities, digestOf, homeAddress, type Host, hostOf } from "./host.ts"
import { linksOf } from "./links.ts"

/**
 * One worker machine as `machines.inspect` serves it. `machines.list` drops `attempts`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Machine = Served<"machines", "inspect">

/**
 * One app's workloads, capabilities and storage.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Workload = Served<"workspaceMaintenance", "workloads">[number]

/**
 * Failures the panel arms. Each makes the matching request fail the way the live host or server does.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface PlatformFaults {
  /** The host refuses the next install review or apply with a failed receipt. */
  readonly install: boolean
  /** App and platform updates fail their health checks. */
  readonly update: boolean
}

/**
 * The platform slice.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface PlatformSlice {
  readonly release: Served<"system", "status">
  readonly applications: ReadonlyArray<Application>
  readonly installed: ReadonlyArray<typeof Installed.Type>
  /** The links between installed apps, granted, pending or revoked, as the caller's app page lists them. */
  readonly links: ReadonlyArray<typeof AppLink.Type>
  /** Each installation's audit, by installation id. */
  readonly audits: Readonly<Record<string, typeof History.Type>>
  /** `null` when the server has no host agent. */
  readonly host: Host | null
  /** The platform release; `null` when the host does not manage updates. */
  readonly installation: Served<"workspaceMaintenance", "installation">
  readonly machines: ReadonlyArray<Machine>
  readonly workloads: ReadonlyArray<Workload>
  readonly services: Served<"workspaceMaintenance", "infrastructure">
  readonly faults: PlatformFaults
  /**
   * The runtime and service settings each earlier host revision applied, newest first. The host keeps them so a
   * rollback can restore them; the receipt history only names the changes.
   */
  readonly settings: ReadonlyArray<HostSettingsRevision>
}

/**
 * The runtime and service settings one host revision applied.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface HostSettingsRevision {
  readonly revision: number
  readonly runtime: NonNullable<typeof HostProviders.Type["runtime"]>
  readonly services: NonNullable<typeof HostProviders.Type["services"]>
}

const minute = 60_000
const hour = 60 * minute
const day = 24 * hour

/**
 * The platform version an update offers, and the one a rollback returns to.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const releases = { next: "0.2.0", previous: "0.1.0-beta.1" } as const

const tideGrants = [
  "apps.call",
  "storage.objects.read",
  "storage.objects.write",
  "search.documents.write",
  "connections.list",
  "connections.execute",
  "intelligence.use",
  "notifications.send"
]

const guestAccessOf: Record<string, NonNullable<typeof Installed.Type["guestAccess"]>> = {
  tide: { actions: ["tide.timeline.read", "tide.notes.write"], tester: true },
  journal: { actions: ["notes.read", "notes.write"], tester: true }
}

// The accounts an app's manifest asks for. Journal's inbox has no binding yet, so a setup request stays open for it.
const connectionsOf: Record<string, NonNullable<typeof Installed.Type["connections"]>> = {
  tide: [
    {
      slot: "inbox",
      kind: "account",
      provider: "google",
      purpose: "Find mail that needs an answer.",
      required: false,
      multiple: false,
      scope: "user",
      operations: ["google.gmail.messages.list", "google.gmail.messages.get"],
      optionalOperations: ["google.gmail.messages.send"]
    },
    {
      slot: "code",
      kind: "repository",
      provider: "github",
      purpose: "Write about what you ship.",
      required: false,
      multiple: false,
      scope: "user",
      operations: ["github.issues.list"],
      optionalOperations: ["github.issues.create"]
    }
  ],
  drive: [{
    slot: "issues",
    kind: "repository",
    provider: "github",
    purpose: "Attach files to issues.",
    required: false,
    multiple: false,
    scope: "user",
    operations: ["github.issues.list"],
    optionalOperations: ["github.issues.create"]
  }],
  library: [{
    slot: "books",
    kind: "server",
    provider: "openapi",
    purpose: "Search your own book server.",
    required: false,
    multiple: false,
    scope: "user",
    operations: ["openapi.library.searchBooks"],
    optionalOperations: ["openapi.library.addBook"]
  }],
  journal: [{
    slot: "inbox",
    kind: "account",
    provider: "google",
    purpose: "Find unread messages for your journal.",
    required: false,
    multiple: false,
    scope: "user",
    operations: ["google.gmail.messages.list"]
  }]
}

/**
 * The installation record of `app`.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const installedOf = (
  app: Pick<CastApp, "id" | "slug" | "name" | "publisher" | "web" | "status" | "healthy">,
  lastUsed: number | null
): typeof Installed.Type => {
  const dashboard = dashboards[app.slug]
  const grants = app.slug === "tide"
    ? tideGrants
    : app.slug === "journal"
    ? [
      "storage.objects.read",
      "search.documents.write",
      "connections.list",
      "connections.execute",
      "apps.call",
      "events.subscribe"
    ]
    : [
      "storage.objects.read",
      "search.documents.write",
      // An app that asks for an account may list and call connected accounts.
      ...connectionsOf[app.slug] ? ["connections.list", "connections.execute"] : []
    ]

  return {
    id: InstallationId.make(app.id),
    slug: app.slug,
    ...dashboard ? { dashboard } : {},
    name: app.name,
    defaultName: app.name,
    // The operator pins Library's name, so Console shows a locked name it cannot edit.
    nameLocked: app.slug === "library",
    web: app.web,
    canEnable: app.status === "disabled",
    nameSource: app.slug === "library" ? "operator" : "publisher",
    origin: "https://" + app.slug + ".example.com",
    version: "1.0.0",
    // The server sends the publisher key's SHA-256 fingerprint, never a name.
    publisher: digestOf(app.publisher),
    status: app.status,
    revision: 2,
    grants,
    ...guestAccessOf[app.slug] ? { guestAccess: guestAccessOf[app.slug] } : {},
    ...connectionsOf[app.slug] ? { connections: connectionsOf[app.slug] } : {},
    ...catalogCapabilities,
    healthy: app.healthy,
    lastUsed
  }
}

/**
 * The first audit entries of a new installation.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const auditOf = (app: typeof Installed.Type, at: number): typeof History.Type => ({
  retentionDays: 90,
  events: [
    {
      at: at + minute,
      actor: "Owner",
      action: "grants",
      target: app.slug,
      reason: "Approved the requested capabilities",
      outcome: "success",
      requestId: previewId("operation", 1000 + app.revision),
      digest: digestOf(app.slug),
      grants: app.grants,
      previousRevision: 1,
      revision: 2
    },
    {
      at,
      actor: "Owner",
      action: "install",
      target: app.slug,
      reason: "Installed from the catalog",
      outcome: "success",
      requestId: previewId("operation", 2000 + app.revision),
      digest: digestOf(app.slug),
      grants: app.required,
      previousRevision: 0,
      revision: 1
    }
  ]
})

const machineNames = ["vps-primary", "Home server", "Studio Mac", "Garage NAS", "Spare laptop", "Office mini"]

const machinesOf = (cast: Cast, now: number): ReadonlyArray<Machine> => {
  const count = { fresh: 0, setup: 0, household: 2, heavy: 12 }[cast.scenario]
  const apps = cast.platform.apps.filter((app) => app.slug !== "tide")

  return Array.from({ length: count }, (_, index) => {
    const online = index % 4 !== 1
    const capacity = 2 + index % 3

    return {
      id: DeviceId.make(previewId("machine", index)),
      app: apps[index % apps.length].slug,
      label: machineNames[index % machineNames.length] + (index < machineNames.length ? "" : " " + (index + 1)),
      expires: null,
      revoked: false,
      heartbeat: online ? now - (index + 2) * 1200 : now - (index + 1) * 90 * minute,
      online,
      advertised: online ? capacity - 1 : 0,
      capacity,
      capabilities: ["image.checksum"],
      draining: index === 5,
      attempts: Array.from({ length: online ? 4 : 1 }, (_, attempt) => ({
        run: RunId.make(previewId("run", index * 4 + attempt)),
        job: "image.checksum",
        generation: 1,
        started: now - (attempt + 1) * 17 * minute,
        finished: attempt === 0 && online ? null : now - (attempt + 1) * 17 * minute + 42_000,
        outcome: attempt === 0 && online ? null : attempt === 2 ? "failed" : "completed",
        active: attempt === 0 && online
      }))
    }
  })
}

const workloadOf = (app: CastApp, index: number, now: number): Workload => ({
  app: app.id,
  capabilities: ["storage", "mcp", "search", "apps"],
  blocked: [],
  storage: { stored: 360_000_000 + index * 50_000_000, reserved: 48_000_000, limit: 10_000_000_000 },
  runs: app.slug !== "tide" ? [] : Array.from({ length: 12 }, (_, run) => ({
    id: previewId("run", 900 + run),
    name: run % 2 ? "tide.tags.nightly" : "tide.people.stats",
    kind: "schedule" as const,
    status: run === 3 ? "failed" as const : "completed" as const,
    startedAt: now - (run + 1) * 19 * minute,
    finishedAt: now - (run + 1) * 19 * minute + 350 + run * 271,
    trace: null
  })),
  schedules: app.slug !== "tide" ? [] : [
    { id: "schedule-people", name: "tide.people.stats", revision: 1, paused: false, nextRun: now + 8 * minute },
    { id: "schedule-tags", name: "tide.tags.nightly", revision: 1, paused: false, nextRun: now + 132 * minute },
    { id: "schedule-alerts", name: "tide.alerts.brief", revision: 3, paused: true, nextRun: null }
  ]
})

const serviceRows = [
  ["Observability", "axiom", "Connected", "Logs and traces readable"],
  ["Object storage", "r2", "Connected", "Bucket reachable"],
  ["Email", "resend", "Configured", "Configuration only"],
  ["Cache", "valkey", "Connected", "Broker reachable"],
  ["Backups", "external", "Reported", "Scheduled recovery checks passed"],
  ["Embeddings", "gateway", "Configured", "Configuration only"],
  ["Search", "postgres", "Connected", "8,429 indexed documents"],
  ["Realtime", "valkey", "Connected", "Broker reachable"],
  ["Credentials", "database", "Configured", "Configuration only"],
  ["Rate limits", "postgres", "Configured", "Configuration only"],
  ["Media", "sharp", "Configured", "Configuration only"],
  ["Error reports", "sentry", "Incomplete", "Missing ERROR_DSN"],
  ["PDF", "local", "Configured", "Configuration only"],
  ["OCR", "tesseract", "Configured", "Configuration only"],
  ["Geocoding", "off", "Off", "Not enabled"],
  ["SMS", "off", "Off", "Not enabled"],
  ["Upload scanning", "clamav", "Configured", "Configuration only"],
  ["Public assets", "direct", "Configured", "Configuration only"]
] as const

const servicesOf = (cast: Cast, now: number): PlatformSlice["services"] => {
  const apps = cast.platform.apps.map((app) => app.slug)

  return serviceRows.map(([name, provider, status, detail], index) => {
    // A fresh install has configured nothing it would need to reach.
    const fresh = cast.scenario === "fresh" && status !== "Off"

    return {
      name,
      provider: fresh ? "environment" : provider,
      status: fresh ? "Configured" : status,
      detail: fresh ? "Configuration only" : detail,
      apps: status === "Off" ? [] : apps.filter((_, app) => (app + index) % 3 !== 0),
      lastSuccess: status === "Connected" && !fresh ? now - (index + 1) * 4 * minute : null
    }
  })
}

const installationOf = (cast: Cast, now: number): PlatformSlice["installation"] => {
  const base = {
    version: platformVersion,
    available: null,
    channel: "stable" as const,
    mode: "notify" as const,
    checkedAt: cast.scenario === "fresh" ? null : now - 6 * minute,
    result: null,
    pending: false
  }
  if (cast.scenario === "fresh" || cast.scenario === "setup") return base

  return {
    ...base,
    available: releases.next,
    approval: digestOf("platform@" + releases.next),
    rollback: { version: releases.previous, approval: digestOf("platform@" + releases.previous), compatible: true },
    notes: "Improves recovery checks and search indexing.",
    migrations: 2,
    ...cast.scenario === "heavy" ? { scheduled: { version: releases.next, zone: "UTC", hour: 3, paused: false } } : {}
  }
}

// An app the host registers from its own configuration rather than installs. It has no installation, so the owner
// assigns its model roles and may add new ones.
const registeredOf = (cast: Cast): ReadonlyArray<Application> =>
  cast.scenario === "household" || cast.scenario === "heavy"
    ? [{
      id: "analytics",
      name: "Analytics",
      host: "analytics." + homeAddress.domain,
      proxy: false,
      capabilities: ["web", "jobs"],
      modelRoles: ["reports"],
      commands: []
    }]
    : []

/**
 * Build the platform slice from the cast.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const platform = (cast: Cast, now: number): PlatformSlice => {
  const installed = cast.platform.apps.map((app, index) => installedOf(app, now - (index + 1) * hour))
  const registered = registeredOf(cast)

  return {
    release: { version: platformVersion, revision: "preview", ready: true, capabilities: [] },
    applications: registered,
    installed,
    // Journal also chose Recipes, which is not installed, so that link waits for the Recipes review.
    links: installed.flatMap((app, index) =>
      linksOf(
        app,
        installed,
        app.slug === "journal"
          ? [{ provider: "recipes", kind: "operation", name: "add_meal", version: 1, mode: "allow" }]
          : [],
        now - day,
        index * 10
      )
    ),
    audits: Object.fromEntries(
      installed.map((app, index) => [app.id, auditOf(app, now - (cast.platform.apps.length - index) * day)])
    ),
    host: hostOf(cast, now),
    installation: installationOf(cast, now),
    machines: machinesOf(cast, now),
    workloads: [
      ...cast.platform.apps.map((app, index) => workloadOf(app, index, now)),
      ...registered.map((app): Workload => ({
        app: app.id,
        capabilities: ["storage", "search"],
        blocked: [],
        storage: { stored: 120_000_000, reserved: 0, limit: 10_000_000_000 },
        runs: [],
        schedules: []
      }))
    ],
    services: servicesOf(cast, now),
    faults: { install: false, update: false },
    settings: []
  }
}
