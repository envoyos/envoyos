/**
 * What the application host measures of its server: capacity, databases, services and each installed app.
 * @stability unstable
 * @since 0.0.1
 */
import type { DiagnosticsHost, ResourceLimits } from "@envoyos/protocol/DiagnosticsHost"

import type { Host } from "./host.ts"

type Diagnostics = typeof DiagnosticsHost.Type
type Limits = typeof ResourceLimits.Type

const minute = 60_000
const hour = 60 * minute
const day = 24 * hour
const megabyte = 1024 ** 2

const standard: Limits = { cpu: 1, memoryMiB: 512, connections: 3 }
const quiet = { active: 0, migrating: 0, blocked: 0, longQueries: 0, idleTransactions: 0, deadlocks: 0 }

const platformDatabases: Diagnostics["databases"] = [
  { name: "core", workload: "core", bytes: 96 * megabyte, sessions: 14, active: 2, limit: null },
  { name: "workflows", workload: "engine", bytes: 41 * megabyte, sessions: 8, active: 1, limit: null }
].map((row) => ({
  ...quiet,
  ...row,
  workload: row.workload as "core" | "engine",
  idle: row.sessions - row.active,
  runtimeSessions: row.sessions,
  runtimeActive: row.active,
  indexes: Math.round(row.bytes * 0.3),
  deadRows: 1_240
}))

const containers: Diagnostics["containers"] = [
  { service: "server", cpu: "3.10%", memory: "412MiB", status: "running" },
  { service: "jobs", cpu: "0.80%", memory: "268MiB", status: "running" },
  { service: "postgres", cpu: "1.90%", memory: "388MiB", status: "running" },
  { service: "gateway", cpu: "0.20%", memory: "34MiB", status: "running" }
]

const incidents = (now: number): Diagnostics["incidents"] => [{
  key: "disk",
  summary: "Less than 10% of the disk was free",
  started: now - 6 * day,
  latest: now - 6 * day + 2 * hour,
  count: 24,
  resolved: now - 6 * day + 2 * hour,
  notified: true
}]

const appReport = (
  app: Host["managed"][number],
  index: number,
  now: number,
  limits: Limits
): Diagnostics["apps"][number] => ({
  id: app.id,
  limits,
  profile: { minimum: 2, recommended: 3, listeners: 0, workflows: 1, requiresIssuer: true },
  attempts: 0,
  ...app.running && {
    sample: {
      sampledAt: now,
      lastSuccess: now,
      database: "ready",
      used: 1 + index % 2,
      max: limits.connections,
      issuer: "available",
      worker: "available",
      ai: index % 2 === 0 ? "available" : "disabled",
      storage: "available",
      ready: true
    },
    logs: [
      { at: now - 4 * minute, level: "Info", topic: "Worker" },
      { at: now - 18 * minute, level: "Warning", topic: "Request" },
      { at: now - 41 * minute, level: "Info", topic: "Database" }
    ]
  }
})

/**
 * The host with diagnostics that match its installed apps. An app keeps the limits it had in the last report.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const withDiagnostics = (host: Host, now: number): Host => {
  const managed = host.managed.filter((app) => app.status !== "removed")
  const limitsOf = (id: string) => host.diagnostics?.apps.find((app) => app.id === id)?.limits ?? standard
  const databases = managed.filter((app) => !app.static).map((app, index): Diagnostics["databases"][number] => ({
    ...quiet,
    name: app.slug,
    workload: "app",
    bytes: app.databaseBytes,
    sessions: app.running ? 1 + index % 2 : 0,
    idle: app.running ? 1 + index % 2 : 0,
    runtimeSessions: app.running ? 1 + index % 2 : 0,
    runtimeActive: 0,
    limit: limitsOf(app.id).connections,
    indexes: Math.round(app.databaseBytes * 0.25),
    deadRows: 80
  }))
  const applications = databases.reduce((total, row) => total + (row.limit ?? 0), 0)
  const sessions = databases.reduce((total, row) => total + row.sessions, 0) +
    platformDatabases.reduce((total, row) => total + row.sessions, 0)

  return {
    ...host,
    diagnostics: {
      sampledAt: now,
      capacity: { cores: 4, load: 0.62, memoryMiB: 8192, availableMiB: 4710, diskMiB: 81_920, freeDiskMiB: 52_300 },
      connections: {
        sessions,
        active: 3,
        idle: sessions - 3,
        migrating: 0,
        blocked: 0,
        maximum: 200,
        reserved: 5,
        platform: 40,
        migrations: 4,
        applications,
        available: Math.max(0, 151 - applications)
      },
      databases: [...platformDatabases, ...databases],
      containers,
      apps: managed.map((app, index) => appReport(app, index, now, limitsOf(app.id))),
      incidents: host.diagnostics?.incidents ?? incidents(now)
    }
  }
}

/**
 * The host after the owner changed the limits of the app `id`.
 * @stability unstable
 * @category combinators
 * @since 0.0.1
 */
export const withLimits = (host: Host, id: string, limits: Limits): Host =>
  host.diagnostics
    ? {
      ...host,
      diagnostics: {
        ...host.diagnostics,
        apps: host.diagnostics.apps.map((app) => app.id === id ? { ...app, limits } : app)
      }
    }
    : host
