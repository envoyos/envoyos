import { assert, layer } from "@effect/vitest"
import { pruneRuns as pruneAgentRuns } from "@envoyos/agents/Retention"
import { definitions, runs as agentRuns, steps as agentSteps } from "@envoyos/agents/Schema"
import { pruneRequests } from "@envoyos/ai/Retention"
import { requests } from "@envoyos/ai/Schema"
import { Database } from "@envoyos/database/Database"
import { attempts as workloadAttempts } from "@envoyos/database/schema/Workloads"
import { pruneWorkloads } from "@envoyos/database/Workloads"
import { vault } from "@envoyos/identity/Schema"
import { type AgentId, type AgentRunId, type ObjectId, OwnerId, type RunId } from "@envoyos/sdk/Identifiers"
import { pruneEvents, pruneMoves, pruneUploads } from "@envoyos/storage/maintenance/Retention"
import { events, moves } from "@envoyos/storage/maintenance/Schema"
import { blobs, uploads } from "@envoyos/storage/uploads/Schema"
import { pruneIncidents } from "@envoyos/telemetry/incidents/Retention"
import { incidents, notes } from "@envoyos/telemetry/incidents/Schema"
import { pruneOccurrences, pruneRuns, pruneToolRuns } from "@envoyos/workflows/Retention"
import { occurrences, schedules } from "@envoyos/workflows/scheduling/Schema"
import { attempts, history, runs, toolFlows, toolRuns } from "@envoyos/workflows/Schema"
import { eq, inArray } from "drizzle-orm"
import { Effect } from "effect"
import { randomUUID } from "node:crypto"

import { Postgres } from "../setup/Postgres.ts"

const day = 86_400_000
const now = Date.UTC(2026, 2, 31, 23)
const owner = OwnerId.make(randomUUID())

layer(Postgres.layer, { timeout: "90 seconds" })("Retention of runs, usage and incidents", (it) => {
  it.effect("prunes terminal runs with their attempts, history and occurrences", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const db = yield* Database
        const old = now - 91 * day
        const run = (status: "completed" | "running", updated: number, parent: RunId | null = null) => ({
          id: randomUUID() as RunId,
          parent,
          app: "alpha",
          job: "demo.echo",
          principal: owner,
          key: randomUUID(),
          digest: "digest",
          input: {},
          status,
          created: old,
          updated,
          deadline: now + day,
          due: old
        })
        const finished = run("completed", old)
        const parent = run("completed", old)
        const active = run("running", old, parent.id)
        const recent = run("completed", now - day)
        const schedule = randomUUID()

        yield* db.insert(runs).values([finished, parent, active, recent])
        yield* db.insert(attempts).values([finished, active].map((row) => ({
          run: row.id,
          generation: 1,
          machine: "primary",
          started: old
        })))
        yield* db.insert(history).values([0, 1].map((sequence) => ({
          run: finished.id,
          sequence,
          at: old,
          actor: "system",
          state: "completed" as const,
          detail: "done",
          progress: 100
        })))
        yield* db.insert(schedules).values({
          id: schedule,
          owner,
          app: "alpha",
          job: "demo.echo",
          input: {},
          rule: { kind: "interval", everyMs: 3_600_000 },
          misfire: "skip",
          catchUpLimit: 1,
          allowOverlap: false
        })
        yield* db.insert(occurrences).values([finished, active, recent].map((row) => ({
          schedule,
          key: row.id,
          revision: 1,
          submittedAt: old,
          run: row.id
        })))

        // An old occurrence of a recently finished run goes before its run does. An active run keeps its occurrence.
        assert.strictEqual(yield* pruneOccurrences(now - 90 * day, 500), 2)
        assert.deepStrictEqual(
          (yield* db.select({ run: occurrences.run }).from(occurrences).where(eq(occurrences.schedule, schedule)))
            .map((row) => row.run),
          [active.id]
        )

        yield* db.insert(occurrences).values({
          schedule,
          key: "again",
          revision: 1,
          submittedAt: now,
          run: finished.id
        })

        // Cascades run as the table owner, so the runtime removes history it cannot delete directly.
        assert.strictEqual(yield* pruneRuns(now - 90 * day, 500), 1)

        // The parent of a live child stays.
        const ids = [finished.id, parent.id, active.id, recent.id]
        assert.sameMembers(
          (yield* db.select({ id: runs.id }).from(runs).where(inArray(runs.id, ids))).map((row) => row.id),
          [parent.id, active.id, recent.id]
        )
        assert.deepStrictEqual(
          (yield* db.select({ run: attempts.run }).from(attempts).where(inArray(attempts.run, ids))).map((row) =>
            row.run
          ),
          [active.id]
        )
        assert.isEmpty(yield* db.select().from(history).where(eq(history.run, finished.id)))
        assert.isEmpty(yield* db.select().from(occurrences).where(eq(occurrences.run, finished.id)))
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("keeps tool flow receipts that still guard a delivery", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const db = yield* Database
        const credential = randomUUID()
        const flow = randomUUID()

        yield* db.insert(vault).values({
          id: credential,
          owner,
          service: "tools",
          purpose: "flow",
          version: "1",
          ciphertext: "sealed"
        })
        yield* db.insert(toolFlows).values({
          id: flow,
          owner,
          name: "Daily",
          credential,
          steps: [],
          trigger: { kind: "manual" },
          onFailure: "pause",
          enabled: true,
          since: 0
        })
        yield* db.insert(toolRuns).values(
          (["ready", "pending", "running", "completed", "failed"] as const).map((status) => ({
            flow,
            key: status,
            status,
            updated: now - 91 * day
          }))
        )

        assert.strictEqual(yield* pruneToolRuns(now - 90 * day, 500), 2)
        assert.sameMembers(
          (yield* db.select({ key: toolRuns.key }).from(toolRuns).where(eq(toolRuns.flow, flow))).map((row) => row.key),
          ["ready", "pending", "running"]
        )
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("prunes agent runs only after their state is released", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const db = yield* Database
        const agent = randomUUID() as AgentId
        const state = randomUUID()
        const old = now - 91 * day
        const run = (status: "completed" | "running", extra: { state?: string; parent?: AgentRunId } = {}) => ({
          id: randomUUID() as AgentRunId,
          owner,
          environment: "production" as const,
          app: "alpha",
          agent,
          revision: 1,
          grants: [],
          pins: {},
          epoch: 1,
          key: randomUUID(),
          digest: "digest",
          status,
          budget: 100,
          due: old,
          created: old,
          updated: old,
          deadline: old,
          expires: old,
          ...extra
        })
        const released = run("completed")
        const sealed = run("completed", { state })
        const active = run("running")
        const parent = run("completed", { state })
        const child = run("completed", { parent: parent.id })

        yield* db.insert(definitions).values({
          id: agent,
          owner,
          environment: "production",
          app: "alpha",
          revision: 1,
          active: true,
          policy: {} as never,
          created: old
        })
        yield* db.insert(vault).values({
          id: state,
          owner,
          service: "agent",
          purpose: "state",
          version: "1",
          ciphertext: "sealed"
        })
        yield* db.insert(agentRuns).values([released, sealed, active, parent, child])
        yield* db.insert(agentSteps).values({ run: released.id, generation: 0, kind: "model", created: old })

        assert.strictEqual(yield* pruneAgentRuns(now - 90 * day, 500), 1)
        assert.sameMembers(
          (yield* db.select({ id: agentRuns.id }).from(agentRuns).where(eq(agentRuns.agent, agent))).map((row) =>
            row.id
          ),
          [sealed.id, active.id, parent.id, child.id]
        )
        assert.isEmpty(yield* db.select().from(agentSteps).where(eq(agentSteps.run, released.id)))
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("keeps AI requests inside a monthly budget window", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const db = yield* Database
        const request = {
          owner,
          environment: "production" as const,
          app: "alpha",
          trace: "trace",
          profile: "local",
          revision: 1,
          provider: "ollama" as const,
          model: "small",
          mode: "text" as const,
          attempt: 0,
          reserved: 10,
          estimated: 10
        }
        const monthStart = Date.UTC(2026, 2, 1)
        const cutoff = Date.UTC(2026, 0, 28)

        yield* db.insert(requests).values([
          { ...request, key: "current", state: "completed", started: monthStart, finished: monthStart + 1000 },
          { ...request, key: "expired", state: "completed", started: cutoff - 2000, finished: cutoff - 1000 },
          { ...request, key: "unsettled", state: "running", started: cutoff - 2000 }
        ])

        assert.strictEqual(yield* pruneRequests(now - 62 * day, 500), 1)
        assert.sameMembers(
          (yield* db.select({ key: requests.key }).from(requests).where(eq(requests.owner, owner))).map((row) =>
            row.key
          ),
          ["current", "unsettled"]
        )
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("prunes resolved incidents with their notes and keeps open ones", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const db = yield* Database
        const old = now - 181 * day
        const incident = (fingerprint: string, resolved: number | null) => ({
          environment: "production" as const,
          fingerprint,
          rule: "errors",
          severity: "warning" as const,
          started: old,
          detected: old,
          resolved
        })

        const [resolved, open] = yield* db.insert(incidents).values([
          incident(randomUUID(), old),
          incident(randomUUID(), null)
        ]).returning({ id: incidents.id })
        yield* db.insert(notes).values({ incident: resolved.id, at: old, body: "Fixed" })

        assert.strictEqual(yield* pruneIncidents(now - 180 * day, 500), 1)
        assert.deepStrictEqual(
          (yield* db.select({ id: incidents.id }).from(incidents).where(inArray(incidents.id, [resolved.id, open.id])))
            .map((row) => row.id),
          [open.id]
        )
        assert.isEmpty(yield* db.select().from(notes).where(eq(notes.incident, resolved.id)))
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("prunes finished workload attempts and keeps running ones", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const db = yield* Database
        const old = now - 91 * day
        const attempt = (status: "running" | "completed", finishedAt: number | null) => ({
          id: randomUUID(),
          app: "retention",
          name: "sample.tick",
          kind: "schedule" as const,
          status,
          startedAt: old,
          heartbeat: old,
          finishedAt
        })
        const finished = attempt("completed", old)
        const running = attempt("running", null)

        yield* db.insert(workloadAttempts).values([finished, running])

        assert.strictEqual(yield* pruneWorkloads(now - 90 * day, 500), 1)
        assert.deepStrictEqual(
          (yield* db.select({ id: workloadAttempts.id }).from(workloadAttempts).where(
            eq(workloadAttempts.app, "retention")
          )).map((row) => row.id),
          [running.id]
        )
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("prunes published storage events and keeps unpublished ones", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const db = yield* Database
        const old = now - 8 * day
        const event = (publishedAt: number | null) => ({
          id: randomUUID(),
          app: "retention",
          owner,
          kind: "storage.upload.completed",
          target: randomUUID(),
          createdAt: old,
          publishedAt
        })
        const published = event(old)
        const unpublished = event(null)

        yield* db.insert(events).values([published, unpublished])

        assert.strictEqual(yield* pruneEvents(now - 7 * day, 500), 1)
        assert.deepStrictEqual(
          (yield* db.select({ id: events.id }).from(events).where(eq(events.app, "retention"))).map((row) => row.id),
          [unpublished.id]
        )
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("prunes cleaned uploads and keeps live ones", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const db = yield* Database
        const old = now - 31 * day
        const upload = (state: "pending" | "completed", cleanedAt: number | null) => {
          const id = randomUUID()
          return {
            id,
            app: "retention",
            owner,
            bytes: 1,
            sha256: "digest",
            name: "note.txt",
            mediaType: "text/plain",
            objectId: randomUUID() as ObjectId,
            principal: owner,
            keyDigest: id,
            requestDigest: "request",
            temporary: false,
            location: "primary",
            key: id,
            partSize: 1,
            createdAt: old,
            expiresAt: old,
            state,
            cleanedAt
          }
        }
        const cleaned = upload("completed", old)
        const pending = upload("pending", null)
        const uncleaned = upload("completed", null)

        yield* db.insert(uploads).values([cleaned, pending, uncleaned])

        assert.strictEqual(yield* pruneUploads(now - 30 * day, 500), 1)
        assert.sameMembers(
          (yield* db.select({ id: uploads.id }).from(uploads).where(eq(uploads.app, "retention"))).map((row) => row.id),
          [pending.id, uncleaned.id]
        )
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("prunes closed blob moves and keeps open ones", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const db = yield* Database
        const old = now - 31 * day
        const blob = randomUUID()
        const move = (state: "closed" | "switched" | "rolledBack") => ({
          id: randomUUID(),
          blobId: blob,
          source: "local",
          sourceKey: blob,
          destination: "primary",
          destinationKey: blob,
          state,
          createdAt: old
        })
        const closed = move("closed")
        const switched = move("switched")
        const rolledBack = move("rolledBack")

        yield* db.insert(blobs).values({
          id: blob,
          app: "retention",
          owner,
          bytes: 1,
          sha256: "digest",
          location: "local",
          key: blob,
          createdAt: old
        })
        yield* db.insert(moves).values([closed, switched, rolledBack])

        assert.strictEqual(yield* pruneMoves(now - 30 * day, 500), 1)
        assert.sameMembers(
          (yield* db.select({ id: moves.id }).from(moves).where(eq(moves.blobId, blob))).map((row) => row.id),
          [switched.id, rolledBack.id]
        )
      }).pipe(Effect.provide(runtime))
    }))
})
