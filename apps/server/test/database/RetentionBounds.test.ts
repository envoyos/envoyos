/**
 * Retention for tables that grew without bound: read inbox items, evaluation reports, expired MCP clients and deleted
 * schedules. The last case keeps every Core table pruned or bounded for a stated reason.
 */
import * as PgClient from "@effect/sql-pg/PgClient"
import { assert, layer } from "@effect/vitest"
import { evaluations } from "@envoyos/ai/context/Schema"
import { pruneEvaluations } from "@envoyos/ai/Retention"
import { Database } from "@envoyos/database/Database"
import { pruneClients } from "@envoyos/mcp/Retention"
import { clients } from "@envoyos/mcp/Schema"
import { pruneInbox } from "@envoyos/notifications/Retention"
import { inbox, occurrences } from "@envoyos/notifications/Schema"
import { OwnerId, type RunId } from "@envoyos/sdk/Identifiers"
import { pruneSchedules } from "@envoyos/workflows/Retention"
import { occurrences as scheduled, schedules } from "@envoyos/workflows/scheduling/Schema"
import { runs } from "@envoyos/workflows/Schema"
import { inArray } from "drizzle-orm"
import { Effect } from "effect"
import { randomUUID } from "node:crypto"

import { targets } from "../../src/modules/retention/Targets.ts"
import { Postgres } from "../setup/Postgres.ts"

const day = 86_400_000
const now = Date.UTC(2026, 2, 31, 23)
const old = now - 91 * day
const owner = OwnerId.make(randomUUID())

/** The tables of each target whose name is not itself a table. */
const prunedTables: Readonly<Record<string, ReadonlyArray<string>>> = {
  audit: ["core.identity_audit", "core.installation_history", "events.audit"],
  "identity.anonymous_denies": ["core.identity_audit"],
  "identity.expired": ["core.passkey_challenges", "core.authorization_codes"],
  "storage.reclaimBlobs": ["storage.blobs"],
  "storage.purgeRows": ["storage.objects"],
  "storage.expireTemporary": ["storage.objects"],
  "storage.expireUploads": ["storage.uploads"],
  "storage.releaseNative": ["storage.native_objects"],
  "mcp.expired": ["mcp.requests", "mcp.sessions", "mcp.refresh_tokens", "mcp.programs"],
  "notifications.expired": [
    "notifications.telegram_interactions",
    "notifications.telegram_codes",
    "notifications.challenges"
  ],
  "storage.sweepOrphans": [],
  "storage.checkUsage": []
}

/** Tables no target prunes, each with the reason its size stays bounded. */
const keptTables: Readonly<Record<string, string>> = {
  "agents.controls": "one row per owner",
  "agents.definitions": "one or a few per installed app, and an app purge removes them",
  "ai.connections": "the owner creates these by hand, a few at a time",
  "ai.limits": "the owner creates these by hand, a few at a time",
  "ai.profiles": "the owner creates these by hand, a few at a time",
  "core.app_links": "one per pair of installed apps, and cascades from the caller",
  "core.app_sessions": "cascades from its session family, which every sign-in prunes",
  "core.blocked_capabilities": "one or a few per installed app, and an app purge removes them",
  "core.credentials": "each row belongs to a record that deletes it, or an app purge removes it",
  "core.devices": "the owner creates these by hand, a few at a time",
  "core.guests": "the owner creates these by hand, a few at a time",
  "core.installation_operations": "one per installation",
  "core.installations": "one per installed app",
  "core.invitations": "the owner creates these by hand, a few at a time",
  "core.owner": "the single owner",
  "core.passkeys": "the owner creates these by hand, a few at a time",
  "core.recovery_codes": "a fixed set per owner",
  "core.retention_runs": "one row per retention target",
  "core.session_families": "every sign-in deletes the expired families",
  "core.setting_overrides": "one per setting and scope, and an app purge removes an app's",
  "core.setting_revisions": "one per setting",
  "core.workspace_grants": "the owner creates these by hand, a few at a time",
  "events.enabled_apps": "one or a few per installed app, and an app purge removes them",
  "events.revisions":
    "one per published record. Runs, agent runs and files remove theirs, and an app purge removes an app's",
  "events.routes": "a fixed seed catalogue",
  "events.rules": "the owner creates these by hand, a few at a time",
  "events.subscribers": "a fixed seed catalogue",
  "integrations.api_clients": "the owner creates these by hand, a few at a time",
  "integrations.authorizations": "each OAuth start deletes the expired flows",
  "integrations.bindings": "one or a few per installed app, and an app purge removes them",
  "integrations.call_windows": "one per binding",
  "integrations.connections": "the owner creates these by hand, a few at a time",
  "integrations.grants": "one per binding revision",
  "integrations.syncs": "one per binding revision and operation",
  "integrations.targets": "one per connection target",
  "integrations.tool_packages": "the owner creates these by hand, a few at a time",
  "knowledge.indexes": "two configurations per index, which knowledge.models keeps",
  "library.instructions": "the owner creates these by hand, a few at a time",
  "library.memories": "memory expiry removes them, and an app purge removes an app's",
  "notifications.channels": "the owner creates these by hand, a few at a time",
  "notifications.preferences": "one per app and category",
  "notifications.telegram_links": "the owner creates these by hand, a few at a time",
  "recovery.isolation": "a single row",
  "search.delivery_lease": "a single row",
  "search.documents": "one per indexed app record, which the app withdraws",
  "search.embedding_queue": "emptied as documents are embedded",
  "search.embeddings": "one per document and model",
  "search.generations": "one or a few per installed app, and an app purge removes them",
  "search.links": "one per document link",
  "search.models": "knowledge.models keeps the two newest",
  "search.rebuilds": "one per model",
  "storage.collections": "one or a few per installed app, and an app purge removes them",
  "storage.placement": "a single row per location",
  "storage.quotas": "one per app and owner",
  "storage.recovery_pins": "one per restore in progress",
  "webhooks.endpoints": "the owner creates these by hand, a few at a time",
  "workflows.machines": "the owner creates these by hand, a few at a time",
  "workflows.schedule_changes": "a queue that reconciliation empties",
  "workflows.tool_flows": "the owner creates these by hand, a few at a time",
  "workflows.worker_policies": "one per installation"
}

const inRuntime = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.flatMap(Postgres, ({ runtime }) => Effect.provide(effect, runtime))

layer(Postgres.layer, { timeout: "60 seconds" })("Retention bounds", (it) => {
  it.effect("prunes old read inbox items once no occurrence names them", () =>
    inRuntime(Effect.gen(function*() {
      const db = yield* Database
      const item = (groupKey: string, read: number | null, updated: number) => ({
        id: randomUUID(),
        owner,
        app: "alpha",
        category: "updates",
        groupKey,
        content: {} as typeof inbox.$inferInsert["content"],
        updated,
        read
      })
      const pruned = item("pruned", old, old)
      const unread = item("unread", null, old)
      const recent = item("recent", now, now)
      const named = item("named", old, old)
      yield* db.insert(inbox).values([pruned, unread, recent, named])
      yield* db.insert(occurrences).values({
        owner,
        app: "alpha",
        dedupe: "named",
        item: named.id,
        at: now,
        content: {} as typeof occurrences.$inferInsert["content"]
      })

      assert.strictEqual(yield* pruneInbox(now - 90 * day, 500), 1)

      const left = yield* db.select({ id: inbox.id }).from(inbox).where(
        inArray(inbox.id, [pruned.id, unread.id, recent.id, named.id])
      )
      assert.sameMembers(left.map(({ id }) => id), [unread.id, recent.id, named.id])
    })))

  it.effect("prunes evaluation reports and expired MCP clients past their window", () =>
    inRuntime(Effect.gen(function*() {
      const db = yield* Database
      const report = (created: number) => ({
        owner,
        environment: "production" as const,
        app: "alpha",
        created,
        report: []
      })
      const client = (expires: number) => ({
        owner,
        name: "Client",
        scopes: [],
        discovery: "direct" as const,
        audience: "https://mcp.os.localhost",
        clientId: randomUUID(),
        redirect: "https://client.example/callback",
        ongoing: false,
        challenge: "challenge",
        created: old,
        expires,
        window: old
      })
      yield* db.insert(evaluations).values([report(old), report(now)])
      yield* db.insert(clients).values([client(old), client(now + day)])

      assert.strictEqual(yield* pruneEvaluations(now - 90 * day, 500), 1)
      assert.strictEqual(yield* pruneClients(now - 30 * day, 500), 1)

      assert.deepStrictEqual(yield* db.select({ created: evaluations.created }).from(evaluations), [{ created: now }])
      assert.deepStrictEqual(yield* db.select({ expires: clients.expires }).from(clients), [{ expires: now + day }])
    })))

  it.effect("prunes a deleted schedule once its occurrences are gone", () =>
    inRuntime(Effect.gen(function*() {
      const db = yield* Database
      const schedule = (deleted: boolean) => ({
        id: randomUUID(),
        owner,
        app: "alpha",
        job: "demo.echo",
        stableKey: randomUUID(),
        input: {},
        rule: { kind: "interval" as const, everyMs: 3_600_000 },
        misfire: "skip" as const,
        catchUpLimit: 1,
        allowOverlap: false,
        deleted
      })
      const gone = schedule(true)
      const held = schedule(true)
      const live = schedule(false)
      const run = {
        id: randomUUID() as RunId,
        app: "alpha",
        job: "demo.echo",
        principal: owner,
        key: randomUUID(),
        digest: "digest",
        input: {},
        status: "completed" as const,
        created: old,
        updated: old,
        deadline: now + day,
        due: old
      }
      yield* db.insert(schedules).values([gone, held, live])
      yield* db.insert(runs).values(run)
      yield* db.insert(scheduled).values({ schedule: held.id, key: run.id, revision: 1, submittedAt: old, run: run.id })

      assert.strictEqual(yield* pruneSchedules(now, 500), 1)

      const left = yield* db.select({ id: schedules.id }).from(schedules).where(
        inArray(schedules.id, [gone.id, held.id, live.id])
      )
      assert.sameMembers(left.map(({ id }) => id), [held.id, live.id])
    })))

  it.effect("prunes or keeps for a reason every Core table", () =>
    inRuntime(Effect.gen(function*() {
      const sql = yield* PgClient.PgClient
      const pruned = targets.flatMap(({ name }) => prunedTables[name] ?? [name])

      // A table is bounded when a target prunes it or a cascade from a pruned table removes its rows.
      const unbounded = yield* sql<{ name: string }>`
        WITH RECURSIVE bounded(oid) AS (
          SELECT c.oid FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE n.nspname || '.' || c.relname IN ${sql.in(pruned)}
          UNION SELECT k.conrelid FROM pg_constraint k JOIN bounded ON k.confrelid = bounded.oid
            WHERE k.contype = 'f' AND k.confdeltype = 'c'
        )
        SELECT n.nspname || '.' || c.relname AS name
        FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE c.relkind IN ('r', 'p')
          AND n.nspname NOT IN ('pg_catalog', 'information_schema', 'metadata', 'alpha', 'beta', 'demo')
          AND c.oid NOT IN (SELECT oid FROM bounded)
        ORDER BY 1
      `

      assert.deepStrictEqual(unbounded.map(({ name }) => name), Object.keys(keptTables).sort())
    })))
})
