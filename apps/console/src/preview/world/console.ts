import { Installed } from "@envoyos/api/Installations"
import { ongoingAccess } from "@envoyos/protocol/IdentityInvitations"
import { platformVersion } from "@envoyos/protocol/Version"
import { Schema } from "effect"

import { previewPageSizes } from "../../atoms/preview.ts"
import type { Page } from "../../features/shell/model/pages.ts"
import type { DisplayRecord } from "../../lib/displayRecord.ts"
import type { View } from "../../lib/routeView.ts"
import { automationWorld } from "./automations.ts"
import { previewInstallations } from "./installed.ts"
import { retentionWorld } from "./retention.ts"
import { tideContent, tideTools } from "./tideTools.ts"
import { operations } from "./toolRuns.ts"
import { traceSpans } from "./traceSpans.ts"

/**
 * Build independent sample records for one preview tab.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export function createWorld(scenario: string) {
  const now = Date.now()
  const minute = 60000
  const jobs = [
    "Sync account",
    "Index documents",
    "Generate thumbnails",
    "Back up objects",
    "Refresh project metrics",
    "Verify checksums",
    "Deliver digest",
    "Archive activity"
  ]
  const apps = ["tide", "drive", "photos", "system", "analytics", "drive", "system", "tide"]
  const providers = ["Google", "GitHub", "PostHog", "Cloudflare", "Vercel", "Google"]
  const trace = "dc41d3b842e26f7f36bb4c63a5770d16"
  const runs = Array.from({ length: scenario === "large" ? 600 : 20 }, (_, i) => ({
    id: "run-" + (8241 - i),
    job: jobs[i % 8],
    app: apps[i % 8],
    status: i === 0 ? "failed" : i === 1 ? "running" : i === 2 ? "queued" : i === 6 ? "reconciling" : "completed",
    journaled: i === 6,
    created: now - (i * i + 3) * minute,
    updated: now - (i * i + 2) * minute,
    version: 3,
    generation: 1,
    progress: i === 1 ? 64 : i === 2 ? 0 : i === 6 ? 66 : 100,
    trace,
    ...(i === 0 ? { failure: "Google authorization expired. Reconnect the Personal account before retrying." } : {})
  }))
  const panels = [
    ["health", "API latency", "P95 (ms)", 84],
    ["infrastructure", "Memory", "Used (GB)", 3.7],
    ["database", "PostgreSQL", "database_size_bytes", 13228575],
    ["workflows", "Queue", "Waiting", 1],
    ["storage", "Storage", "Stored (GB)", 12.4],
    ["errors", "Errors", "Requests", 3]
  ] as const
  const samples = panels.map(([id, name, unit, value], i) => ({
    id,
    name,
    scope: "installation",
    freshness: scenario === "stale" ? "stale" : scenario === "partial" && i % 2 ? "unavailable" : "current",
    collectedAt: now - (scenario === "stale" ? 45 * minute : 15000),
    readings: Array.from({ length: 32 }, (_, step) => {
      const n = 31 - step
      if (id === "errors") return n === 0 ? value : n % 9 === 0 ? 2 : 0
      if (id === "storage") return Number((value - Math.floor(n / 4) * 0.25).toFixed(2))
      const scale = 1 + Math.sin(n * (i + 1) * 0.5) * 0.2 + Math.sin(n * 2.3) * 0.12
      return id === "workflows" ? 1 + n % 4 : Number((value * scale).toFixed(id === "infrastructure" ? 1 : 0))
    }),
    values: { [unit]: value, ...(id === "database" ? { database_connections: 8, database_connection_limit: 100 } : {}) }
  }))
  const fixtures: Record<Page, Array<DisplayRecord>> = {
    automations: [automationWorld(now)],
    overview: samples,
    inbox: [
      {
        title: "Account sync failed",
        summary: "Your Google connection expired. Reconnect your account in Tide to resume syncing.",
        app: "tide",
        resource: { type: "run", id: runs[0]?.id }
      },
      {
        title: "Review Drive access",
        summary: "Drive needs permission to read files in your shared folder. Review the folder permissions in Drive.",
        app: "drive"
      },
      {
        title: "Weekly backup verified",
        summary: "The latest backup passed the restore check.",
        app: "photos"
      },
      {
        title: "Index rebuilt",
        summary: "Search is up to date. New files are ready to find.",
        app: "system"
      }
    ].map((message, i) => ({
      ...message,
      id: "notice-" + i,
      updated: now - (i + 1) * minute * 13,
      status: i < 2 ? "Unread" : "Read"
    })),
    activity: [],
    applications: ["Tide", "Drive", "Photos", "Analytics"].map((name) => ({
      name,
      id: name.toLowerCase(),
      modelRoles: name === "Tide" ? ["drafting", "classification"] : [],
      version: platformVersion,
      status: "Active",
      host: name.toLowerCase() + ".example.com",
      capabilities: ["web", "jobs", "search"]
    })),
    deployments: [
      {
        name: "Production",
        ready: true,
        capabilities: ["storage", "workflows", "telemetry"],
        version: platformVersion,
        revision: "04dcfb6",
        status: "Active",
        updated: now - 3600000
      },
      { name: "Previous release", revision: "23b22b7", version: platformVersion, status: "Archived" }
    ],
    machines: [
      {
        name: "vps-primary",
        id: "6f1d2c3b-4a5e-4f60-8a71-92b3c4d5e6f7",
        app: "drive",
        capabilities: ["image.checksum"],
        advertised: 3,
        online: true,
        capacity: 4,
        heartbeat: now - 2400,
        draining: false
      },
      {
        name: "Home server",
        id: "worker-2",
        app: "drive",
        capabilities: ["image.checksum"],
        advertised: 2,
        online: false,
        capacity: 2,
        heartbeat: now - 5400000
      }
    ],
    infrastructure: samples,
    database: [
      { name: "Active connections", value: 8 },
      { name: "Waiting locks", value: 0 },
      { name: "Pool limit", value: 20 },
      { name: "database_size_bytes", value: 13228575 },
      { name: "database_migrations_applied", value: 3 },
      { name: "database_runtime_owned_tables", value: 0 }
    ],
    workflows: jobs.map((name, i) => ({ name, app: apps[i], concurrency: 3, version: 3, attempts: 5 })),
    runs,
    queues: [
      {
        app: "journal",
        name: "Journal",
        dispatch: { active: 3, queued: 2, oldestSeconds: 8, reason: "capacity" },
        concurrency: 3,
        capacity: 1000,
        startMinute: 0,
        endMinute: 1440,
        timezone: "UTC",
        state: "active",
        revision: 2
      },
      {
        app: "photos",
        name: "Photos",
        dispatch: { active: 1, queued: 0, oldestSeconds: 0, reason: "draining" },
        concurrency: 2,
        capacity: 500,
        startMinute: 540,
        endMinute: 1020,
        timezone: "Asia/Kolkata",
        state: "draining",
        revision: 4
      }
    ],
    schedules: jobs.slice(0, 5).map((job, i) => ({
      job,
      id: "schedule-" + i,
      rule: { kind: "interval", everyMs: minute * 15 * (i + 1) },
      misfire: "catch_up_once",
      retrySafe: i > 0,
      ...(i === 0 && { lastSkippedAt: now - minute * 15, skipReason: "Previous run active" }),
      app: apps[i],
      revision: 1,
      nextAt: now + minute * 15 * (i + 1),
      paused: i === 4,
      timezone: "Asia/Kolkata"
    })),
    events: ["account.expired", "document.indexed", "object.created", "backup.verified", "report.ready"].map((
      name,
      i
    ) => ({
      name,
      id: "event-" + i,
      app: apps[i],
      occurred: now - (2 + i * i * 180) * minute,
      trace,
      resource: name.split(".")[0],
      resourceId: name.split(".")[0] + "-" + i,
      revision: i + 1,
      correlation: "correlation-" + i,
      causation: i === 0 ? null : "event-" + (i - 1)
    })),
    approvals: [{
      id: "approval-1",
      job: "Export project report",
      app: "analytics",
      status: "Pending",
      expires: now + 3600000
    }],
    storage: apps.slice(0, 4).map((app, i) => ({
      id: app,
      app,
      objects: [212, 319, 1482, 41][i],
      bytes: (i + 1) * 1345210900,
      limit: 8589934592,
      reserved: i === 1 ? 412000000 : 0,
      retained: [7812451, 432141234, 0, 9012390][i]
    })),
    uploads: [
      {
        id: "upload-32",
        name: "Archive.zip",
        bytes: 412000000,
        app: "drive",
        scope: "drive",
        state: "pending",
        section: "Transfer",
        created: now - 4 * minute,
        expires: now + 58 * minute
      },
      ...["thumbnail", "scan", "ocr", "pdf"].map((kind, i) => ({
        id: "process-" + i,
        section: "Processing",
        kind,
        name: kind,
        app: i === 0 ? "photos" : "drive",
        scope: i === 0 ? "photos" : "drive",
        implementation: ["sharp", "clamav", "tesseract", "local"][i],
        bytes: [2800000, 750000, 385000, 1490000][i],
        attempts: i === 2 ? 2 : 1,
        version: i === 0 ? 3 : 1,
        consent: false,
        updated: now - (i + 1) * minute * 8,
        state: i === 2 ? "retry" : "completed"
      }))
    ],
    cache: [
      { name: "hits", value: 24361 },
      { name: "misses", value: 106 },
      { name: "evictions", value: 5 },
      { name: "loads", value: 32 },
      { name: "waits", value: 3 },
      { name: "errors", value: 0 },
      { name: "remoteErrors", value: 0 },
      { name: "profile", value: "valkey" },
      { name: "remoteHits", value: 74 },
      { name: "size", value: 122 },
      { name: "capacity", value: 896 },
      { name: "settingsTtlMs", value: 60000 },
      { name: "searchTtlMs", value: 15000 }
    ],
    search: [
      { name: "generation", value: 32 },
      { name: "documents", value: 1496 },
      { name: "indexAgeMs", value: 12000 },
      { name: "failed", value: 0 },
      {
        name: "rebuilds",
        value: [{ phase: "complete", processed: 1496, failed: 0, updatedAt: now - 3 * 86400000 }]
      }
    ],
    retention: [retentionWorld(now)],
    backups: Object.entries({
      inventory_ms: now - 3 * 3600000 + 90000,
      repository_bytes: 3198485555,
      remote: 1,
      database_envoyos_bytes: 412318720,
      database_envoyos_connections: 14,
      kit_status: 1,
      objects_status: 1,
      objects: 1435,
      expected: 1435,
      object_bytes: 2786166835,
      listed: 1,
      point_bytes: 412318720,
      gap_seconds: 10800,
      snapshot_ms: now - 3 * 3600000,
      snapshot_last_ms: now - 3 * 3600000,
      snapshot_seconds: 72,
      snapshot_reason: 0,
      snapshot_status: 1,
      check_ms: now - 3 * 3600000 + 60000,
      check_last_ms: now - 3 * 3600000 + 60000,
      check_seconds: 41,
      check_reason: 0,
      check_status: 1,
      restore_ms: now - 8930000,
      restore_last_ms: now - 8930000,
      restore_seconds: 93,
      restore_reason: 0,
      restore_status: 1,
      restore_latest: 1
    }).map(([name, value]) => ({ name: "external_core_" + name, value, section: "Recovery" })),
    providers: [
      {
        id: "28386ffa-ca50-4bca-8fbb-b315603e9c45",
        name: "Production",
        rotatedAt: now - 7 * 86400000,
        lastUsedAt: now - 2 * minute,
        provider: "anthropic",
        enabled: true
      },
      { id: "cf8021cd-356e-45c4-851d-0286d7efbe6b", name: "Research", provider: "openai", enabled: true }
    ],
    "ai-access": [],
    models: [
      {
        name: "tide-draft",
        model: "claude-sonnet-5-5",
        provider: "anthropic",
        enabled: true,
        revision: 3,
        roles: [{ app: "tide", role: "drafting", allowExternal: true }],
        apps: [],
        connection: "28386ffa-ca50-4bca-8fbb-b315603e9c45",
        streaming: true,
        tools: true,
        privacy: ["internal"],
        aliases: [],
        maxTokens: 8000,
        context: 96000,
        modes: ["text", "vision", "structured"],
        pricing: { revision: 1, input: 4000000, output: 10000000 }
      },
      {
        name: "tide-small",
        model: "claude-haiku-5-5",
        provider: "anthropic",
        enabled: true,
        revision: 2,
        roles: [
          { app: "tide", role: "classification", allowExternal: true },
          { app: "drive", role: "tagging", allowExternal: true },
          { app: "system", role: "console-filter" }
        ],
        apps: [],
        connection: "28386ffa-ca50-4bca-8fbb-b315603e9c45",
        streaming: true,
        tools: true,
        privacy: ["internal"],
        aliases: [],
        maxTokens: 2000,
        context: 96000,
        modes: ["text", "vision", "structured"],
        pricing: { revision: 1, input: 200000, output: 500000 }
      },
      {
        name: "search-embeddings",
        model: "nomic-embed-text",
        provider: "ollama",
        enabled: true,
        revision: 1,
        roles: [{ app: "system", role: "search-embedding" }],
        apps: [],
        streaming: false,
        tools: false,
        privacy: ["internal", "confidential", "private"],
        aliases: [],
        maxTokens: 1,
        context: 8192,
        modes: ["embedding"],
        dimension: 768
      },
      {
        name: "search-small",
        model: "all-minilm",
        provider: "ollama",
        enabled: true,
        revision: 1,
        apps: [],
        streaming: false,
        tools: false,
        privacy: ["internal", "confidential", "private"],
        aliases: [],
        maxTokens: 1,
        context: 512,
        modes: ["embedding"],
        dimension: 384
      },
      {
        name: "research",
        model: "gpt-5.4-mini",
        connection: "cf8021cd-356e-45c4-851d-0286d7efbe6b",
        revision: 1,
        context: 96000,
        maxTokens: 2000,
        aliases: [],
        privacy: ["internal"],
        streaming: true,
        pricing: { revision: 1, input: 750000, output: 4500000 },
        provider: "openai",
        enabled: false,
        apps: ["analytics"],
        modes: ["text"]
      }
    ],
    agents: [
      {
        id: "bdf26002-cfa3-455d-9b20-a7d282e86aca",
        name: "Research assistant",
        app: "tide",
        revision: 3,
        paused: false,
        globalPaused: false,
        definition: {
          name: "research",
          instructions: "Summarize recent activity",
          profile: "drafting",
          privacy: "internal",
          skills: ["summarize"],
          grants: [{
            binding: "cbd25218-28e0-496d-9ba2-f532a8afc240",
            revision: 1,
            operation: "google.gmail.messages.list",
            target: "me"
          }],
          maxTurns: 12,
          maxTools: 8,
          maxCost: 250000,
          maxTokens: 8000,
          timeout: 120000,
          retention: 86400000
        }
      },
      {
        id: "771c56bd-888a-4cb4-9d6a-34bf54a82aa6",
        name: "Document curator",
        app: "drive",
        revision: 1,
        paused: false,
        globalPaused: false,
        definition: {
          name: "curator",
          instructions: "Tag a document",
          profile: "tagging",
          privacy: "internal",
          skills: [],
          grants: [],
          maxTurns: 4,
          maxTools: 0,
          maxCost: 100000,
          maxTokens: 2000,
          timeout: 60000,
          retention: 86400000
        }
      }
    ],
    "agent-runs": [{
      agent: "bdf26002-cfa3-455d-9b20-a7d282e86aca",
      name: "Summarize weekly activity",
      app: "tide",
      status: "running",
      id: "6f1d2a4e-8c3b-4f7a-9e21-5b0c7d9a1301",
      parent: null,
      reason: null,
      receipt: null,
      revision: 3,
      turn: 7,
      created: now - 5 * minute,
      updated: now - minute,
      deadline: now + minute,
      expires: now + 86400000,
      calls: 6,
      cost: 325,
      budget: 1000
    }],
    mcp: [
      ...tideTools,
      ...tideContent,
      {
        section: "Clients",
        id: "0d4c6b2e-7a1f-4e8b-9c35-2f6a8d1b4e70",
        name: "Local editor",
        clientId: "envoyos-desktop",
        lastUsed: now - minute,
        scopes: [{ app: "tide", resources: true, prompts: true }],
        discovery: "dynamic",
        audience: "https://mcp.example.invalid/mcp",
        created: now - 86400000,
        expires: now + 30 * 86400000,
        revoked: false
      },
      {
        section: "Sessions",
        id: "5a9e3c1d-2b7f-4d6a-8e40-1c3f5b7d9a20",
        client: "0d4c6b2e-7a1f-4e8b-9c35-2f6a8d1b4e70",
        started: now - 10 * minute,
        expires: now + 50 * minute,
        closed: false
      }
    ],
    usage: [
      ...Array.from({ length: 90 }, (_, i) => ["tide", "tide", "drive", "photos"].map((app, j) => {
        const requests = 8 + Math.round(6 * Math.cos(i / 2 + j)) + ((i * 13 + j * 5) % 7)
        const input = requests * (298 + j * 50)
        const output = requests * (109 + j * 2)
        return {
          day: (Math.floor(now / 86400000) - i) * 86400000,
          app,
          requests,
          input,
          output,
          cached: requests * 68,
          tokens: input + output,
          role: j === 0 ? "drafting" : "classification",
          agent: j === 0 ? "research" : j === 2 ? "curator" : null,
          provider: "anthropic",
          model: j === 0 ? "claude-sonnet-5-5" : "claude-haiku-5-5",
          cost: j === 0 ? input * 4 + output * 10 : Math.round(input * 0.2 + output * 0.5),
          outstanding: i === 0 && j === 0 ? 18000 : 0
        }
      })).flat(),
      {
        id: "9b2e4d6f-1a3c-4e5b-8d7f-0a2c4e6b8d11",
        title: "tide",
        app: "tide",
        role: "drafting",
        agent: "bdf26002-cfa3-455d-9b20-a7d282e86aca",
        model: "claude-sonnet-5-5",
        provider: "anthropic",
        started: now - 2 * minute,
        state: "completed",
        finished: now - 2 * minute + 683,
        tokens: 407,
        input: 298,
        output: 109,
        cached: 68,
        cost: 2282
      },
      {
        id: "cbd25218-28e0-496d-9ba2-f532a8afc24a",
        title: "tide",
        app: "tide",
        role: "drafting",
        agent: "bdf26002-cfa3-455d-9b20-a7d282e86aca",
        model: "claude-sonnet-5-5",
        provider: "anthropic",
        started: now - 15 * minute,
        state: "unresolved",
        cost: null,
        reserved: 18000,
        outstanding: 18000
      }
    ],
    budgets: [{ id: "3e7a9c1b-5d2f-4a6e-8b0c-9d1f3a5c7e90", name: "Monthly limit", limit: 25000000, period: "month" }],
    accounts: providers.map((provider, i) => ({
      provider: provider.toLowerCase(),
      id: "cbd25218-28e0-496d-9ba2-f532a8afc25" + i,
      label: i === 0 ? "Personal" : provider,
      health: i === 0 ? "consent" : i === 1 ? "degraded" : "healthy",
      state: i === 0 ? "reauthorize" : "active",
      failures: i === 1 ? 3 : 0,
      cooldown: i === 1 ? now + 4 * minute : null,
      checked: now - 20 * minute,
      rotatedAt: now - 2000 * minute,
      lastUsed: now - 30 * minute,
      scopes: ["read"]
    })),
    bindings: [
      {
        name: "inbox",
        slot: "inbox",
        app: "tide",
        provider: "google",
        id: "cbd25218-28e0-496d-9ba2-f532a8afc240",
        connection: "cbd25218-28e0-496d-9ba2-f532a8afc255",
        active: true,
        revision: 1,
        kind: "account",
        target: "me",
        environment: "production",
        operations: ["google.gmail.messages.list"],
        policy: { dailyCalls: 50 },
        access: "google.gmail.messages.list",
        status: "Active"
      },
      {
        name: "issues",
        slot: "issues",
        app: "drive",
        provider: "github",
        id: "cbd25218-28e0-496d-9ba2-f532a8afc241",
        connection: "cbd25218-28e0-496d-9ba2-f532a8afc251",
        active: true,
        revision: 2,
        kind: "repository",
        target: "12345678",
        environment: "production",
        operations: ["github.issues.list", "github.issues.create"],
        policy: { dailyCalls: 25, outputFields: ["id", "title"] },
        access: "github.issues.list, github.issues.create",
        status: "Active"
      }
    ],
    integrations: operations.map((item) => ({ ...item })),
    executions: [{
      binding: "cbd25218-28e0-496d-9ba2-f532a8afc240",
      connection: "cbd25218-28e0-496d-9ba2-f532a8afc255",
      revision: 1,
      id: "cbd25218-28e0-496d-9ba2-f532a8afc123",
      operation: "google.gmail.messages.list",
      app: "tide",
      provider: "google",
      state: "completed",
      source: "owner",
      started: now - 2 * minute,
      target: "me",
      trace
    }, {
      id: "request-1",
      binding: "cbd25218-28e0-496d-9ba2-f532a8afc240",
      connection: "cbd25218-28e0-496d-9ba2-f532a8afc250",
      started: now - minute,
      operation: "google.gmail.messages.list",
      app: "tide",
      provider: "google",
      state: "failed",
      reason: "Consent required",
      trace
    }, {
      id: "cbd25218-28e0-496d-9ba2-f532a8afc125",
      source: "owner",
      revision: 2,
      binding: "cbd25218-28e0-496d-9ba2-f532a8afc241",
      connection: "cbd25218-28e0-496d-9ba2-f532a8afc251",
      started: now - 3 * minute,
      operation: "github.issues.create",
      app: "drive",
      provider: "github",
      state: "pending",
      digest: "example",
      target: "12345678",
      trace
    }],
    webhooks: [{
      label: "Repository events",
      provider: "github",
      version: 2,
      enabled: true,
      id: "hook-1",
      rejected: 1,
      lastFailure: "Invalid signature",
      events: ["issue.updated"],
      deliveries: [{ id: "delivery-1", state: "failed", created: now - 5 * minute, direction: "outgoing" }]
    }, {
      label: "Release events",
      provider: "github",
      version: 1,
      enabled: true,
      id: "hook-2",
      events: ["release.published"],
      deliveries: []
    }],
    notifications: [{ name: "Personal email", kind: "email", verified: now - minute, disabled: null, id: "email" }],
    logs: runs.map((run, i) => ({
      id: String(i),
      operation: run.job,
      app: run.app,
      at: run.updated,
      outcome: run.status === "failed" ? "error" : i % 6 === 0 ? "warning" : "info",
      trace: i % 2 ? trace : trace.slice(0, -3) + "000",
      span: null,
      parent: null,
      durationMs: null,
      database: null
    })),
    traces: traceSpans(trace, now - 180000),
    metrics: samples,
    errors: [
      ...["reported", "rejected", "dropped", "unmapped"].map((name) => ({
        name,
        value: name === "reported" ? 3 : 0,
        scope: "axiom",
        freshness: "current"
      })),
      {
        section: "Reported",
        app: "tide",
        operation: "Sync account",
        reason: "Authorization expired",
        outcome: "error",
        at: now - 2 * minute,
        trace,
        span: null,
        parent: null,
        durationMs: null,
        database: null
      }
    ],
    guests: [{
      id: "3c7d9a52-8e14-4b6f-a0d2-5f1e6c8b9a03",
      name: "Demo reviewer",
      app: "drive",
      demo: true,
      role: "reader",
      workspace: "demo",
      actions: [],
      revision: 1,
      redeemUntil: now + 86400000,
      createdAt: now - 2 * 86400000,
      guest: "d9264de4-24bc-4695-befa-09c2f906e604",
      expires: now + 86400000,
      confirmed: false,
      revoked: false
    }, {
      id: crypto.randomUUID(),
      name: "Family editor",
      app: "journal",
      demo: false,
      role: "contributor",
      workspace: "family",
      actions: ["notes.read", "notes.write"],
      revision: 1,
      redeemUntil: now - 99 * 86400000,
      createdAt: now - 100 * 86400000,
      guest: crypto.randomUUID(),
      expires: ongoingAccess,
      confirmed: true,
      revoked: false
    }],
    shares: [
      {
        id: "8a2f4c61-3b5d-4e7a-9c0b-1d2e3f4a5b6c",
        name: "Project notes",
        app: "journal",
        audience: "link",
        guest: null,
        resource: "document",
        resourceName: "Project notes",
        resourceId: "0b1c2d3e-4f50-4617-8293-a4b5c6d7e8f9",
        actions: ["preview", "comment"],
        live: false,
        publishedRevision: "7d361c290cb3",
        indexed: false,
        passphraseRequired: true,
        limit: 3,
        maxFiles: null,
        maxBytes: null,
        installationRevision: 1,
        createdAt: now - 3 * 86400000,
        uses: 3,
        expires: now + 86400000,
        revoked: null,
        status: "Limit reached"
      },
      {
        id: "9b3a5d72-4c6e-4f8b-8d1c-2e3f4a5b6c7d",
        name: "Family album",
        app: "drive",
        audience: "guest",
        guest: "family-1",
        resource: "file",
        resourceName: "Family album",
        resourceId: "1c2d3e4f-5061-4728-93a4-b5c6d7e8f9a0",
        actions: ["preview", "download"],
        live: true,
        publishedRevision: null,
        indexed: false,
        passphraseRequired: false,
        limit: null,
        maxFiles: null,
        maxBytes: null,
        installationRevision: 1,
        createdAt: now - 2 * 86400000,
        uses: 1,
        expires: now + 86400000,
        revoked: null,
        status: "Active"
      },
      {
        id: "ac4b6e83-5d7f-4a9c-9e2d-3f4a5b6c7d8e",
        name: "Collect photos",
        app: "drive",
        audience: "link",
        guest: null,
        resource: "drop",
        resourceName: "Collect photos",
        resourceId: "2d3e4f50-6172-4839-a4b5-c6d7e8f9a0b1",
        actions: ["upload"],
        live: false,
        publishedRevision: null,
        indexed: false,
        passphraseRequired: false,
        limit: null,
        maxFiles: 12,
        maxBytes: 52428800,
        installationRevision: null,
        createdAt: now - 86400000,
        uses: 0,
        expires: now + 86400000,
        revoked: null,
        status: "Unavailable"
      }
    ],
    sessions: [{ id: crypto.randomUUID(), kind: "owner", verified: now - minute, expires: now + 86400000 }],
    devices: [
      {
        id: "6f1d2c3b-4a5e-4f60-8a71-92b3c4d5e6f7",
        name: "vps-primary",
        kind: "worker",
        app: "drive",
        actions: ["execute"],
        expires: now + 30 * 86400000,
        lastUse: now - minute,
        revoked: false
      },
      {
        id: "bd5c7f94-6e80-4bad-8f3e-4a5b6c7d8e9f",
        name: "MacBook",
        kind: "terminal",
        app: "system",
        actions: ["inspect"],
        expires: now + 7 * 86400000,
        lastUse: now - 25 * minute,
        revoked: false
      }
    ],
    credentials: [{
      id: crypto.randomUUID(),
      service: "Google",
      purpose: "OAuth",
      createdAt: now - 22000 * minute,
      rotatedAt: now - 2200 * minute,
      lastUsedAt: now - 8 * minute,
      version: "2",
      suspended: false,
      dependents: ["Tide inbox", "Personal mail"]
    }],
    audit: [
      {
        id: crypto.randomUUID(),
        action: "device.approve",
        decision: "allow",
        at: now - 33 * minute,
        trace
      },
      {
        id: "ce6d8fa5-7f91-4cbe-9f4a-5b6c7d8e9fa0",
        action: "share.create",
        decision: "allow",
        at: now - 40 * minute,
        trace,
        actor: "owner",
        target: "8a2f4c61-3b5d-4e7a-9c0b-1d2e3f4a5b6c",
        audience: "link",
        resource: "document",
        resourceId: "0b1c2d3e-4f50-4617-8293-a4b5c6d7e8f9",
        actions: ["preview", "comment"],
        grantExpires: now + 86400000
      }
    ],
    updates: [{
      version: "0.2.0",
      available: "0.3.0",
      approval: "a".repeat(64),
      rollback: { version: "0.1.0", approval: "b".repeat(64), compatible: true },
      checkedAt: now - 6 * minute,
      channel: "stable",
      mode: "notify",
      migrations: 2,
      notes: "Improves recovery checks and search indexing.",
      pending: false,
      result: null
    }],
    services: [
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
    ].map(([name, provider, status, detail]) => ({ name, provider, status, detail })),
    settings: [
      {
        app: "*",
        category: "*",
        preference: {
          channels: ["telegram", "email"],
          timezone: "UTC",
          urgentBypass: true,
          quiet: { start: 1320, end: 480 }
        }
      },
      {
        app: "*",
        category: "activity",
        preference: {
          channels: ["email"],
          timezone: "UTC",
          urgentBypass: false,
          digest: { minute: 540 },
          dailyLimit: 20
        }
      }
    ]
  }

  const records = ({ page, id, before, mode, level, since, app, trace: filterTrace }: View) => {
    const period = { "5m": 5, "15m": 15, "1h": 60, "6h": 360, "24h": 1440 }[since] * minute
    if (page === "logs") {
      return fixtures.logs.filter((row) =>
        Number(row.at) >= now - period && (!filterTrace || row.trace === filterTrace) &&
        (!app || app.split(",").includes(String(row.app))) &&
        (!level || level === "info" || row.outcome === "error" || row.outcome === level)
      )
    }
    if (page === "traces" && id !== trace) {
      const roots: Array<DisplayRecord> = Array.from({ length: scenario === "large" ? 100 : 40 }, (_, index) => ({
        id: String(index),
        trace: trace.slice(0, -3) + index.toString(16).padStart(3, "0"),
        app: apps[index % 8],
        operation: jobs[index % 8],
        outcome: index % 7 === 0 ? "failed" : "completed",
        durationMs: index === 0 ? 1260 : 30 + (index * 833) % 3200,
        at: now - Math.floor((index + 1) * period / (scenario === "large" ? 101 : 41)),
        span: "root-" + index,
        parent: null,
        database: null
      }))
      if (id) {
        const root = roots.find((row) => row.trace === id)
        if (!root) return []
        const factor = Number(root.durationMs) / 1260
        return fixtures.traces.map((row, i) => ({
          ...row,
          trace: id,
          app: root.app,
          operation: i === 0 ? root.operation : row.operation,
          at: Number(root.at) + Math.round((Number(row.at) - now + 180000) * factor),
          durationMs: Number((Number(row.durationMs) * factor).toFixed(3)),
          outcome: i === 0 || i === 3 ? root.outcome : "completed"
        }))
      }
      return roots.filter((row) =>
        (!app || app.split(",").includes(String(row.app))) &&
        (mode === "all" || (mode.includes("failures") && row.outcome === "failed") ||
          (mode.includes("slow") && Number(row.durationMs) >= 1000))
      )
    }

    if (page === "ai-access") return fixtures.models
    if (page === "queues") return runs.filter((run) => ["queued", "running"].includes(run.status))
    const rows = fixtures[page === "activity" ? "events" : page]
    const size = previewPageSizes[page]
    if (scenario !== "large" || !size) return rows

    const start = before ? rows.findIndex((row) => row.id === before) + 1 : 0
    return rows.slice(start, start + size)
  }

  if (scenario === "large") {
    const accessPages = new Set<Page>(["audit", "devices", "sessions", "credentials", "guests", "shares"])

    for (
      const page of [
        "inbox",
        "audit",
        "events",
        "devices",
        "sessions",
        "credentials",
        "accounts",
        "uploads",
        "applications",
        "schedules",
        "workflows",
        "agents",
        "webhooks",
        "guests",
        "storage",
        "shares"
      ] as const
    ) {
      const examples = fixtures[page]
      if (!examples.length) continue

      fixtures[page] = Array.from({ length: 120 }, (_, i) => {
        const item = examples[i % examples.length]!

        // Access rows decode their IDs as UUIDs.
        const id = accessPages.has(page) ? "00000000-0000-4000-8000-" + String(i).padStart(12, "0") : page + "-" + i

        return { ...item, id, ...(item.name ? { name: item.name + " " + (i + 1) } : {}) }
      })
    }
  }

  fixtures.applications.push(...previewInstallations(now))

  // Installed apps are keyed by installation ID, as the API keys them.
  const workloads = fixtures.applications.map((item, index) => ({
    app: Schema.is(Installed)(item.installation) ? item.installation.id : item.id,
    blocked: new Array<string>(),
    capabilities: ["storage", "mcp", "search"],
    storage: { stored: 3600000000 + index * 50000000, reserved: 480000000, limit: 10000000000 },
    runs: item.id === "tide" ?
      Array.from({ length: 12 }, (_, i) => ({
        id: "attempt-" + i,
        name: i % 2 ? "tide.tags.nightly" : "tide.people.stats",
        kind: "schedule",
        status: i === 3 ? "failed" : "completed",
        startedAt: now - (i + 1) * 19 * minute,
        finishedAt: now - (i + 1) * 19 * minute + 350 + i * 271,
        trace: i === 0 ? trace.slice(0, -3) + "000" : null
      })) :
      [],
    schedules: item.id === "tide" ?
      [
        { id: "schedule-people", name: "tide.people.stats", revision: 1, paused: false, nextRun: now + 8 * minute },
        { id: "schedule-tags", name: "tide.tags.nightly", revision: 1, paused: false, nextRun: now + 132 * minute },
        { id: "schedule-alerts", name: "tide.alerts.brief", revision: 3, paused: true, nextRun: null }
      ] :
      []
  }))

  return { fixtures, records, runs, minute, trace, now, workloads }
}
