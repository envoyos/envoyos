import { assert, layer } from "@effect/vitest"
import * as Definitions from "@envoyos/agents/Definitions"
import { leaseMs } from "@envoyos/agents/execution/Queue"
import { dispatch as triggers } from "@envoyos/agents/execution/Triggers"
import * as Memory from "@envoyos/agents/library/Memory"
import { worker } from "@envoyos/agents/Runner"
import * as Runs from "@envoyos/agents/Runs"
import { pendingEvents, runs } from "@envoyos/agents/Schema"
import { AIConfig } from "@envoyos/ai/AIConfig"
import { usage } from "@envoyos/ai/Budgets"
import { configure } from "@envoyos/ai/Models"
import { Database } from "@envoyos/database/Database"
import { publish } from "@envoyos/events/Outbox"
import { outbox } from "@envoyos/events/Schema"
import * as Bindings from "@envoyos/integrations/Bindings"
import { discoverTargets } from "@envoyos/integrations/connections/Discovery"
import { connectOAuth } from "@envoyos/integrations/connections/OAuth"
import { decide } from "@envoyos/integrations/executions/Approvals"
import * as OAuth from "@envoyos/integrations/providers/OAuth"
import { review } from "@envoyos/integrations/Review"
import { connections } from "@envoyos/integrations/Schema"
import type { Definition } from "@envoyos/protocol/Agents"
import { AgentRunId } from "@envoyos/sdk/Identifiers"
import { expectFailure } from "@envoyos/testing/Failures"
import { eq } from "drizzle-orm"
import { Clock, ConfigProvider, Deferred, Effect, Fiber, Layer } from "effect"
import { TestClock } from "effect/testing"
import { WorkflowEngine } from "effect/workflow"
import { randomUUID } from "node:crypto"
import { createServer } from "node:http"

import { agentPass } from "../fixtures/AgentStages.ts"
import { eventually } from "../fixtures/Eventually.ts"
import { providerReceiver } from "../fixtures/IntegrationProviders.ts"
import { asMigrator } from "../fixtures/Migrator.ts"
import { withoutTable } from "../fixtures/TableOutage.ts"
import { Postgres } from "../setup/Postgres.ts"

// Each pass starts a new engine so only the durable checkpoint can carry work across approval.
const tick = (apps: ReadonlyArray<string>) =>
  agentPass(apps).pipe(
    Effect.provide(worker(apps).pipe(Layer.provideMerge(WorkflowEngine.layerMemory)))
  )

const callback = "https://api.os.localhost/integrations/google/callback"

const calendar = "google.calendar.events.create"

const appointment = { summary: "Planning", start: "2027-01-02T08:00:00Z", end: "2027-01-02T09:00:00Z" }

const model = Effect.gen(function*() {
  const prompts: Array<string> = []
  let limited = false
  let release = () => {}
  const arrived = yield* Deferred.make<void>()
  const server = createServer((request, response) => {
    const parts: Array<Buffer> = []

    request.on("data", (part: Buffer) => parts.push(part))
    request.on("end", () => {
      const prompt = Buffer.concat(parts).toString()
      prompts.push(prompt)

      if (prompt.includes("Rate limited once") && !limited) {
        limited = true
        response.writeHead(429)
        response.end()
        return
      }

      const proposal = prompt.includes(calendar) && !prompt.includes("reference")
      const content = JSON.stringify(
        proposal
          ? { action: "tool", answer: "", tool: 0, arguments: JSON.stringify(appointment) }
          : { action: "answer", answer: "Done", tool: -1, arguments: "{}" }
      )

      const respond = () => {
        response.writeHead(200, { "content-type": "application/json" })
        response.end(JSON.stringify({
          choices: [{ message: { content } }],
          usage: { prompt_tokens: 8, completion_tokens: 10 }
        }))
      }

      // A slow turn answers only when the test releases it, so the test clock decides how long it took.
      if (prompt.includes("Slow turn")) {
        release = respond
        Deferred.doneUnsafe(arrived, Effect.void)
        return
      }

      respond()
    })
  })

  yield* Effect.acquireRelease(
    Effect.callback<void>((resume) => {
      server.listen(0, "127.0.0.1", () => resume(Effect.void))
    }),
    () => Effect.sync(() => {
      server.closeAllConnections()
      server.close()
    })
  )

  const address = server.address()

  if (!address || typeof address === "string") return yield* Effect.die("Model receiver unavailable")

  const settings = Layer.fresh(AIConfig.layer).pipe(
    Layer.provideMerge(ConfigProvider.layerAdd(ConfigProvider.fromUnknown({
      AI_FIXTURE_ORIGIN: "http://127.0.0.1:" + address.port
    })))
  )

  return { prompts, settings, slow: { arrived, release: () => release() } }
})

const policy: typeof Definition.Type = {
  name: "assistant",
  profile: "private",
  instructions: "Prepare the report",
  privacy: "private",
  skills: [],
  grants: [],
  maxTurns: 3,
  maxTools: 1,
  maxCost: 50000,
  maxTokens: 256,
  timeout: 120000,
  retention: 60000
}

// Each case configures the model, and a pass runs every queued agent run, so each case starts with no run of another.
const profile = Effect.fnUntraced(function*(owner: Parameters<typeof configure>[0], timeoutMs?: number) {
  yield* asMigrator(Effect.flatMap(Database, (db) => db.delete(runs)))
  yield* configure(owner, {
    ...timeoutMs !== undefined && { timeoutMs },
    name: "private",
    model: "demo",
    provider: "ollama",
    apps: ["alpha"],
    aliases: [],
    modes: ["structured"],
    enabled: true,
    privacy: ["private"],
    context: 16384,
    maxTokens: 256,
    streaming: true,
    pricing: { revision: 1, input: 1000000, output: 1000000 }
  })
})

type Receiver = Effect.Success<ReturnType<typeof providerReceiver>>

type Fixture = Receiver & Effect.Success<typeof model>

// Each case gets its own owner from the provider receiver. A pass and a trigger dispatch reach every owner, and later
// cases publish the same events, so every agent of the owner stops when the case ends.
const agents = Effect.fnUntraced(function*<A, E, R>(test: (fixture: Fixture) => Effect.Effect<A, E, R>) {
  const { runtime } = yield* Postgres
  const receiver = yield* providerReceiver(callback)
  const fixture = { ...receiver, ...(yield* model) }

  return yield* Effect.gen(function*() {
    yield* profile(fixture.owner)

    return yield* test(fixture).pipe(Effect.ensuring(Runs.stop(fixture.owner, true).pipe(Effect.orDie)))
  }).pipe(Effect.provide(fixture.settings), Effect.provide([runtime, fixture.services]))
})

// Connects a Google account, binds its primary calendar to `alpha` and saves an agent granted the calendar write.
const connected = Effect.fnUntraced(function*({ owner, challenges }: Receiver) {
  const consent = yield* OAuth.start(owner, callback, { label: "Work", operations: [calendar] })
  const parameters = new URL(consent.url).searchParams

  challenges.set("work", parameters.get("code_challenge") ?? "")

  const connection = yield* connectOAuth(owner, callback, parameters.get("state") ?? "", "work")

  yield* discoverTargets(owner, connection.id, "calendar")

  const slot = yield* Bindings.assign(owner, {
    app: "alpha",
    connection: connection.id,
    slot: "calendar",
    environment: "development",
    target: "primary",
    kind: "calendar",
    operations: [calendar]
  })
  const definition = {
    ...policy,
    grants: [{
      _tag: "connection" as const,
      binding: slot.id,
      revision: slot.revision,
      target: "primary",
      operation: calendar
    }]
  }
  const agent = yield* Definitions.save(owner, { app: "alpha", definition })

  return { connection, slot, definition, agent }
})

type Agent = Effect.Success<ReturnType<typeof connected>>["agent"]

// Submits a scheduling task and runs two passes, so the model proposes the calendar write and the run waits for it.
const awaitingApproval = Effect.fnUntraced(function*(owner: Receiver["owner"], agent: Agent) {
  const input = { task: "Schedule", key: randomUUID(), revision: agent.revision }
  const { id } = yield* Runs.submit(owner, "alpha", agent.id, input)

  yield* tick(owner.apps)
  yield* tick(owner.apps)

  return { id, input, view: yield* Runs.inspect(owner, id) }
})

// Approves the proposed write of a run that waits for approval.
const approved = Effect.fnUntraced(function*(owner: Receiver["owner"], agent: Agent) {
  const { id, view } = yield* awaitingApproval(owner, agent)
  if (!view.receipt) return yield* Effect.die("Missing approval reference: " + view.status)

  const action = yield* review(owner, view.receipt)
  yield* decide(owner, view.receipt, { action: "approve", digest: action.receipt.digest })

  return id
})

// Saves three event-triggered agents: `scheduled` on created items with the calendar grant, `other` on the same event
// without grants, and `retried` on updated items with the calendar grant.
const triggered = Effect.fnUntraced(function*(fixture: Receiver) {
  const { owner } = fixture
  const db = yield* Database
  const setup = yield* connected(fixture)
  const automatic = { ...setup.definition, automaticTask: "Schedule", event: "fixture.item.created" }
  const scheduled = yield* Definitions.save(owner, { app: "alpha", definition: automatic })
  const other = yield* Definitions.save(owner, { app: "alpha", definition: { ...automatic, grants: [] } })
  const retried = yield* Definitions.save(owner, {
    app: "alpha",
    definition: { ...automatic, event: "fixture.item.updated" }
  })

  const created = db.transaction((tx) => publish(tx, { app: "alpha", name: automatic.event, id: randomUUID() }))
  const updated = db.transaction((tx) => publish(tx, { app: "alpha", name: "fixture.item.updated", id: randomUUID() }))
  const waiting = (agent: typeof retried.id) => db.select().from(pendingEvents).where(eq(pendingEvents.agent, agent))
  const disconnect = (state: "active" | "disconnected") =>
    db.update(connections).set({ state }).where(eq(connections.id, setup.connection.id))
  const history = (agent: typeof retried.id) =>
    Effect.map(Runs.history(owner), ({ items }) => items.filter((run) => run.agent === agent))

  return { ...setup, db, automatic, scheduled, other, retried, created, updated, waiting, disconnect, history }
})

// Publishes one created and one updated item while the connection is down, so `retried` holds one failed event.
const backedOff = Effect.fnUntraced(function*(fixture: Receiver) {
  const scenario = yield* triggered(fixture)
  const { owner } = fixture

  yield* scenario.created
  yield* scenario.updated
  yield* scenario.disconnect("disconnected")
  yield* triggers(owner.apps)
  const [failed] = yield* scenario.waiting(scenario.retried.id)

  return { ...scenario, failed }
})

layer(Postgres.layer, { timeout: "90 seconds" })("Durable agents", (it) => {
  it.effect("refuses a new run while its app is paused", () =>
    agents(Effect.fnUntraced(function*(fixture) {
      const { owner } = fixture
      const { agent } = yield* connected(fixture)

      yield* Runs.stop(owner, true, "alpha")

      const [state] = yield* Runs.list(owner)
      assert.isTrue(state.paused)
      assert.isFalse(state.globalPaused)
      yield* Runs.submit(owner, "alpha", agent.id, { task: "Schedule", key: randomUUID(), revision: agent.revision })
        .pipe(expectFailure({ _tag: "IntegrationError", reason: "Denied" }))
    })))

  it.effect("cancels a run queued before its app paused", () =>
    agents(Effect.fnUntraced(function*(fixture) {
      const { owner } = fixture
      const { agent } = yield* connected(fixture)
      const queued = yield* Runs.submit(owner, "alpha", agent.id, {
        task: "Schedule",
        key: randomUUID(),
        revision: agent.revision
      })

      yield* Runs.stop(owner, true, "alpha")
      yield* Runs.stop(owner, false, "alpha")

      assert.strictEqual((yield* Runs.inspect(owner, queued.id)).status, "cancelled")
    })))

  it.effect("returns the same run for a repeated submission key", () =>
    agents(Effect.fnUntraced(function*(fixture) {
      const { owner } = fixture
      const { agent } = yield* connected(fixture)
      const input = { task: "Schedule", key: randomUUID(), revision: agent.revision }

      const { id } = yield* Runs.submit(owner, "alpha", agent.id, input)

      assert.strictEqual((yield* Runs.submit(owner, "alpha", agent.id, input)).id, id)
    })))

  it.effect("hides a run from another app", () =>
    agents(Effect.fnUntraced(function*(fixture) {
      const { owner } = fixture
      const { agent } = yield* connected(fixture)

      const { id } = yield* Runs.submit(owner, "alpha", agent.id, {
        task: "Schedule",
        key: randomUUID(),
        revision: agent.revision
      })

      yield* Runs.inspect(owner, id, "beta").pipe(expectFailure({ _tag: "IntegrationError", reason: "Missing" }))
    })))

  it.effect("pages the run history 100 at a time, newest first", () =>
    agents(Effect.fnUntraced(function*(fixture) {
      const { owner } = fixture
      const db = yield* Database
      const { agent } = yield* connected(fixture)
      const first = yield* Runs.submit(owner, "alpha", agent.id, {
        task: "Schedule",
        key: randomUUID(),
        revision: agent.revision
      })
      const [row] = yield* db.select().from(runs).where(eq(runs.id, first.id))

      yield* db.insert(runs).values(Array.from({ length: 149 }, (_, index) => ({
        ...row,
        id: AgentRunId.make(randomUUID()),
        key: randomUUID(),
        created: row.created + index + 1
      })))
      const page = yield* Runs.history(owner)
      const rest = yield* Runs.history(owner, undefined, AgentRunId.make(page.next ?? ""))

      assert.lengthOf(page.items, 100)
      assert.lengthOf(rest.items, 50)
      assert.isNull(rest.next)
      assert.strictEqual(rest.items.at(-1)?.id, first.id)
      yield* Runs.history(owner, undefined, AgentRunId.make(randomUUID())).pipe(
        expectFailure({ _tag: "IntegrationError", reason: "Missing" })
      )
    })))

  it.effect("holds a proposed tool call for approval with the model's input", () =>
    agents(Effect.fnUntraced(function*(fixture) {
      const { owner, writes } = fixture
      const { agent } = yield* connected(fixture)

      const { view } = yield* awaitingApproval(owner, agent)

      assert.strictEqual(view.status, "waiting_approval", view.reason ?? "")
      if (!view.receipt) return assert.fail("Missing approval reference")
      assert.deepStrictEqual((yield* review(owner, view.receipt)).request.input, appointment)
      assert.deepStrictEqual(writes, [])
    })))

  it.effect("writes nothing for a run cancelled after approval", () =>
    agents(Effect.fnUntraced(function*(fixture) {
      const { owner, writes } = fixture
      const { agent } = yield* connected(fixture)
      const cancelled = yield* approved(owner, agent)

      yield* Runs.cancel(owner, cancelled)
      yield* tick(owner.apps)

      assert.deepStrictEqual(writes, [])
    })))

  it.effect("writes once when two passes race over an approved run", () =>
    agents(Effect.fnUntraced(function*(fixture) {
      const { owner, writes } = fixture
      const { agent } = yield* connected(fixture)
      const id = yield* approved(owner, agent)

      yield* Effect.all([tick(owner.apps), tick(owner.apps)], { concurrency: 2 })
      yield* tick(owner.apps)

      assert.deepStrictEqual(writes, ["work"])
      assert.strictEqual((yield* Runs.inspect(owner, id)).answer, "Done")
    })))

  // The worker completes the write and stops before it records the result. History keeps no result to replay.
  it.effect("fails a run whose write result was lost instead of writing again", () =>
    agents(Effect.fnUntraced(function*(fixture) {
      const { owner, writes, prompts } = fixture
      const { definition } = yield* connected(fixture)
      const recorder = yield* Definitions.save(owner, {
        app: "alpha",
        definition: { ...definition, name: "recorder", timeout: 600000 }
      })
      const lost = yield* approved(owner, recorder)

      yield* withoutTable("agents.steps", tick(owner.apps)).pipe(Effect.ignore)
      assert.deepStrictEqual(writes, ["work"])
      assert.strictEqual((yield* Runs.inspect(owner, lost)).status, "running")

      // Later tests read the shared clock, so expire the lease in place instead of advancing time.
      yield* (yield* Database).update(runs).set({ due: 0 }).where(eq(runs.id, lost))
      yield* tick(owner.apps)
      yield* tick(owner.apps)

      assert.containsSubset(yield* Runs.inspect(owner, lost), { status: "failed", reason: "ResultLost" })
      assert.deepStrictEqual(writes, ["work"])
      assert.isFalse(prompts.some((prompt) => /data\\*":null/.test(prompt)))
    })))

  it.effect("fails an approved run without writing once its agent revision is revoked", () =>
    agents(Effect.fnUntraced(function*(fixture) {
      const { owner, writes } = fixture
      const { agent } = yield* connected(fixture)
      const stale = yield* approved(owner, agent)

      yield* Definitions.revoke(owner, agent.id, agent.revision)
      yield* tick(owner.apps)

      assert.deepStrictEqual(writes, [])
      assert.strictEqual((yield* Runs.inspect(owner, stale)).status, "failed")
    })))

  it.effect("hides the completed runs of a revoked agent revision", () =>
    agents(Effect.fnUntraced(function*(fixture) {
      const { owner } = fixture
      const { agent } = yield* connected(fixture)
      const completed = yield* approved(owner, agent)
      yield* tick(owner.apps)
      yield* tick(owner.apps)
      assert.strictEqual((yield* Runs.inspect(owner, completed)).answer, "Done")

      yield* Definitions.revoke(owner, agent.id, agent.revision)
      yield* tick(owner.apps)

      yield* Runs.inspect(owner, completed).pipe(expectFailure({ _tag: "IntegrationError", reason: "Denied" }))
    })))

  it.effect("drops the events an agent matches while its app is paused, so resuming starts none of them", () =>
    agents(Effect.fnUntraced(function*(fixture) {
      const { owner } = fixture
      const { other, created, waiting, history } = yield* triggered(fixture)

      yield* Runs.stop(owner, true, "alpha")
      yield* created
      yield* Runs.stop(owner, false, "alpha")
      yield* triggers(owner.apps)

      assert.isEmpty(yield* waiting(other.id))
      assert.isEmpty(yield* history(other.id))
    })))

  it.effect("starts only the event-triggered agents whose tools are reachable", () =>
    agents(Effect.fnUntraced(function*(fixture) {
      const { scheduled, retried, other, history } = yield* backedOff(fixture)

      assert.isEmpty(yield* history(scheduled.id))
      assert.isEmpty(yield* history(retried.id))
      assert.containsSubset(yield* history(other.id), [{ status: "queued" }])
    })))

  it.effect("backs off a failed event and lets a later event of the same agent go ahead", () =>
    agents(Effect.fnUntraced(function*(fixture) {
      const { owner } = fixture
      const { retried, failed, updated, waiting, disconnect, history } = yield* backedOff(fixture)

      assert.strictEqual(failed.attempts, 1)
      assert.isNotNull(failed.retryAt)

      yield* disconnect("active")
      yield* updated
      yield* triggers(owner.apps)

      assert.containsSubset(yield* history(retried.id), [{ status: "queued" }])
      assert.deepStrictEqual((yield* waiting(retried.id)).map((row) => row.event), [failed.event])
    })))

  it.effect("parks an agent for review on the fifth failure of an event and drops the event", () =>
    agents(Effect.fnUntraced(function*(fixture) {
      const { owner } = fixture
      const { db, retried, waiting, history } = yield* backedOff(fixture)

      yield* db.update(pendingEvents).set({ attempts: 4, retryAt: null }).where(eq(pendingEvents.agent, retried.id))
      yield* triggers(owner.apps)

      const parked = (yield* history(retried.id)).filter((run) => run.status === "failed")
      assert.lengthOf(parked, 1)
      assert.include(parked[0].reason, "Review tool grants")
      assert.lengthOf(yield* waiting(retried.id), 0)
    })))

  it.effect("fails an event-triggered agent once after its binding is revoked, even under racing dispatchers", () =>
    agents(Effect.fnUntraced(function*(fixture) {
      const { owner } = fixture
      const { db, slot, scheduled, waiting, disconnect, history } = yield* backedOff(fixture)

      // The backoff of the event ends, so the revocation below reaches it.
      yield* disconnect("active")
      yield* db.update(pendingEvents).set({ retryAt: null }).where(eq(pendingEvents.agent, scheduled.id))
      yield* Bindings.revoke(owner, slot.id, slot.revision)
      yield* Effect.all([triggers(owner.apps), triggers(owner.apps)], { concurrency: 2 })
      yield* triggers(owner.apps)

      const failures = yield* history(scheduled.id)
      assert.lengthOf(failures, 1)
      assert.strictEqual(failures[0].status, "failed")
      assert.include(failures[0].reason, "Review tool grants")
      assert.lengthOf(yield* waiting(scheduled.id), 1)
    })))

  it.effect("starts the corrected revision of an agent whose binding was revoked", () =>
    agents(Effect.fnUntraced(function*(fixture) {
      const { owner } = fixture
      const { slot, automatic, scheduled, created, history } = yield* triggered(fixture)

      yield* Bindings.revoke(owner, slot.id, slot.revision)
      const corrected = yield* Definitions.save(owner, {
        app: "alpha",
        previous: scheduled,
        definition: { ...automatic, grants: [] }
      })
      yield* created
      yield* triggers(owner.apps)

      assert.containsSubset(yield* history(corrected.id), [{ revision: corrected.revision, status: "queued" }])
    })))

  it.effect("runs a scheduled fan-out within its parent budget and expires private results", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const { owner, services } = yield* providerReceiver(callback)
      const { settings, prompts } = yield* model

      yield* Effect.gen(function*() {
        yield* profile(owner)

        const child = yield* Definitions.save(owner, { app: "alpha", definition: policy })
        const children = ["First", "Second"].map((task) => ({ task, agent: child.id, revision: child.revision }))
        const parent = {
          ...policy,
          children,
          name: "parent",
          parallelism: 2,
          automaticTask: "Summarize",
          schedule: { kind: "once" as const, at: (yield* Clock.currentTimeMillis) + 1000 }
        }

        yield* Definitions.save(owner, { app: "alpha", definition: parent }).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Limited" })
        )

        const root = yield* Definitions.save(owner, { app: "alpha", definition: { ...parent, maxCost: 150000 } })

        yield* TestClock.adjust("1 second")
        yield* tick(owner.apps)
        yield* TestClock.adjust("1 second")
        yield* tick(owner.apps)

        const history = (yield* Runs.history(owner)).items
        const row = history.find((item) => item.agent === root.id)

        assert.isDefined(row)
        assert.lengthOf(history, 3)
        assert.lengthOf(prompts, 3)
        assert.include(prompts[2], "Done")
        assert.strictEqual((yield* Runs.inspect(owner, row.id)).answer, "Done")

        yield* TestClock.adjust("4 minutes")
        yield* tick(owner.apps)

        assert.isNull((yield* Runs.inspect(owner, row.id)).answer)
        assert.lengthOf(prompts, 3)
      }).pipe(Effect.provide(settings), Effect.provide([runtime, services]))
    }))

  it.effect("requeues a rate-limited turn under a new ledger key and completes it after the delay", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const { owner, services } = yield* providerReceiver(callback)
      const { settings, prompts } = yield* model

      yield* Effect.gen(function*() {
        yield* profile(owner)

        const agent = yield* Definitions.save(owner, { app: "alpha", definition: policy })
        const { id } = yield* Runs.submit(owner, "alpha", agent.id, {
          key: randomUUID(),
          revision: agent.revision,
          task: "Rate limited once"
        })

        yield* tick(owner.apps)

        assert.strictEqual((yield* Runs.inspect(owner, id)).status, "queued")
        assert.lengthOf(prompts, 1)

        yield* tick(owner.apps)

        assert.lengthOf(prompts, 1)

        yield* TestClock.adjust("30 seconds")
        yield* tick(owner.apps)

        const view = yield* Runs.inspect(owner, id)

        assert.strictEqual(view.status, "completed", view.reason ?? "")
        assert.strictEqual(view.answer, "Done")
        assert.lengthOf(prompts, 2)

        const ledger = (yield* usage(owner)).filter((row) => row.run === id)

        assert.sameMembers(ledger.map((row) => row.cost === 0 ? row.reason : row.state), ["Limited", "completed"])
        assert.strictEqual(new Set(ledger.map((row) => row.key)).size, 2)
      }).pipe(Effect.provide(settings), Effect.provide([runtime, services]))
    }))

  it.effect("rechecks opted-in memory after an event trigger and rejects disclosure after deletion", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const { owner, services } = yield* providerReceiver(callback)
      const { settings, prompts } = yield* model

      yield* Effect.gen(function*() {
        const db = yield* Database

        yield* profile(owner)

        const memory = yield* Memory.save(owner, {
          app: "alpha",
          scope: "personal",
          category: "preference",
          content: "private-marker",
          source: "owner",
          confidence: 1,
          inferred: false,
          pinned: true,
          revision: 0
        })
        const definition = {
          ...policy,
          memory: true,
          event: "fixture.item.created",
          automaticTask: "Describe the event"
        }

        yield* Definitions.save(owner, {
          app: "alpha",
          definition: { ...definition, privacy: "internal" }
        }).pipe(expectFailure({ _tag: "IntegrationError", reason: "Denied" }))

        const agent = yield* Definitions.save(owner, { app: "alpha", definition })

        yield* db.transaction((tx) => publish(tx, { app: "alpha", name: "fixture.item.created", id: randomUUID() }))
        yield* tick(owner.apps)
        yield* tick(owner.apps)

        const [run] = (yield* Runs.history(owner)).items

        assert.lengthOf(prompts, 1)
        assert.include(prompts[0], "private-marker")
        assert.strictEqual((yield* Runs.inspect(owner, run.id)).answer, "Done")

        // An earlier publication can commit after a newer one has already started its run.
        yield* db.insert(outbox).values({
          app: "alpha",
          name: definition.event,
          resource: "item",
          resourceId: "late-item",
          version: 1,
          revision: 1,
          occurred: 1,
          correlation: randomUUID(),
          trace: randomUUID(),
          payload: { id: "late-item" }
        })
        yield* tick(owner.apps)
        yield* tick(owner.apps)

        assert.lengthOf(prompts, 2)
        assert.include(prompts[1], "late-item")

        const queued = yield* Runs.submit(owner, "alpha", agent.id, {
          key: randomUUID(),
          revision: agent.revision,
          task: "Continue"
        })

        yield* Memory.change(owner, memory.id, { revision: memory.revision, action: "delete" })
        yield* tick(owner.apps)

        yield* Runs.inspect(owner, run.id).pipe(expectFailure({ _tag: "IntegrationError", reason: "Denied" }))
        assert.strictEqual((yield* Runs.inspect(owner, queued.id)).status, "failed")
        assert.lengthOf(prompts, 2)
      }).pipe(Effect.provide(settings), Effect.provide([runtime, services]))
    }))

  it.effect("renews the step lease while a model turn runs past the lease", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const { owner, services } = yield* providerReceiver(callback)
      const { settings, slow } = yield* model

      yield* Effect.gen(function*() {
        const db = yield* Database

        yield* profile(owner, 300000)

        const agent = yield* Definitions.save(owner, { app: "alpha", definition: { ...policy, timeout: 600000 } })
        const { id } = yield* Runs.submit(owner, "alpha", agent.id, {
          key: randomUUID(),
          revision: agent.revision,
          task: "Slow turn"
        })
        const pass = yield* Effect.forkChild(tick(owner.apps))

        yield* Deferred.await(slow.arrived)

        // The heartbeat writes on its own fiber, so each renewal lands in real time.
        const renewed = Effect.gen(function*() {
          const now = yield* Clock.currentTimeMillis

          yield* eventually(
            Effect.map(
              db.select({ due: runs.due }).from(runs).where(eq(runs.id, id)),
              ([row]) => row.due === now + leaseMs
            )
          )
        })

        yield* Effect.repeat(Effect.andThen(TestClock.adjust("30 seconds"), renewed), { times: 4 })

        slow.release()
        yield* Fiber.join(pass)

        const view = yield* Runs.inspect(owner, id)

        assert.strictEqual(view.status, "completed", view.reason ?? "")
        assert.strictEqual(view.answer, "Done")
      }).pipe(Effect.provide(settings), Effect.provide([runtime, services]))
    }))

  it.effect("re-admits a step that hit a database error instead of failing it", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const { owner, services } = yield* providerReceiver(callback)
      const { settings } = yield* model

      yield* Effect.gen(function*() {
        const db = yield* Database

        yield* profile(owner)

        // Expire earlier tests' results first, because expiry also reads the vault this case takes away.
        yield* tick(owner.apps)

        const agent = yield* Definitions.save(owner, {
          app: "alpha",
          definition: { ...policy, name: "steady", timeout: 600000 }
        })
        const { id } = yield* Runs.submit(owner, "alpha", agent.id, {
          key: randomUUID(),
          revision: agent.revision,
          task: "Answer"
        })

        // The checkpoint lives in the credential vault, so the step cannot load it. The failure commit never reads it.
        yield* withoutTable("core.credentials", tick(owner.apps)).pipe(Effect.ignore)

        const [stalled] = yield* db.select().from(runs).where(eq(runs.id, id))
        assert.strictEqual(stalled.status, "running")

        yield* TestClock.adjust("121 seconds")
        yield* tick(owner.apps)

        const [resumed] = yield* db.select().from(runs).where(eq(runs.id, id))
        assert.strictEqual(resumed.status, "completed", resumed.reason ?? "")
        assert.isAbove(resumed.generation, stalled.generation)
      }).pipe(Effect.provide(settings), Effect.provide([runtime, services]))
    }))
})
