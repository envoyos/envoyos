/**
 * Agents use operations other apps provide as tools. The agent's app must hold a granted link to the operation, the
 * grant `apps.call` uses, and Core checks it when it lists the tool, when the agent calls it and on every lease step
 * of the provider run.
 */
import { assert, layer } from "@effect/vitest"
import { save } from "@envoyos/agents/Definitions"
import * as Operations from "@envoyos/agents/Operations"
import { worker as agentWorker } from "@envoyos/agents/Runner"
import * as AgentRuns from "@envoyos/agents/Runs"
import { controls, definitions, runs as agentRuns, steps } from "@envoyos/agents/Schema"
import { configure } from "@envoyos/ai/Models"
import { revoke } from "@envoyos/applications/Links"
import { appLinks } from "@envoyos/applications/Schema"
import { contract } from "@envoyos/applications/Uses"
import { deployment, type Principal } from "@envoyos/integrations/Authority"
import { type Definition, OperationGrant } from "@envoyos/protocol/Agents"
import { AgentId, AgentRunId } from "@envoyos/sdk/Identifiers"
import { make } from "@envoyos/sdk/Jobs"
import { expectFailure } from "@envoyos/testing/Failures"
import { decide, list } from "@envoyos/workflows/Approvals"
import { runs } from "@envoyos/workflows/Schema"
import { eq } from "drizzle-orm"
import { Clock, Deferred, Effect, Fiber, Layer, Schema } from "effect"
import { TestClock } from "effect/testing"
import { WorkflowEngine } from "effect/workflow"
import { randomUUID } from "node:crypto"

import { agentPass } from "../fixtures/AgentStages.ts"
import { eventually } from "../fixtures/Eventually.ts"
import { seedInstallation } from "../fixtures/Installation.ts"
import { installedWorker } from "../fixtures/InstalledWorker.ts"
import { receiver } from "../fixtures/Model.ts"
import { asRequest } from "../fixtures/Request.ts"
import { Postgres } from "../setup/Postgres.ts"

const inRuntime = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.flatMap(Postgres, ({ runtime }) => Effect.provide(effect, runtime))

const job = (name: string) =>
  make({
    name,
    version: 1,
    timeout: 300000,
    attempts: 1,
    concurrency: 4,
    input: Schema.Struct({ title: Schema.String }),
    output: Schema.Struct({ id: Schema.String })
  })

// Notes provides `create`, a write, and `find`, a read, to apps and agents.
const seedNotes = (owner?: Effect.Success<ReturnType<typeof seedInstallation>>["owner"], always = false) =>
  seedInstallation({
    slug: "notes",
    grants: ["jobs.run"],
    features: ["postgres"],
    manifest: {
      id: "notes",
      profile: "background",
      jobs: [job("note.create"), job("note.find")],
      provides: (["create", "find"] as const).map((name) => ({
        name,
        version: 1,
        job: "note." + name,
        title: name === "create" ? "Create a note" : "Find a note",
        description: "The " + name + " operation",
        risk: name === "create" ? "write" as const : "read" as const,
        ...always && { approval: "always" as const },
        audiences: ["apps" as const, "agents" as const]
      })),
      capabilities: { required: ["jobs.run"], optional: [] }
    },
    ...(owner ? { owner } : {})
  })

const policy: typeof Definition.Type = {
  name: "assistant",
  profile: "private",
  instructions: "Plan the week",
  privacy: "private",
  skills: [],
  grants: [],
  maxTurns: 3,
  maxTools: 2,
  maxCost: 50000,
  maxTokens: 256,
  timeout: 120000,
  retention: 60000
}

const plannerGrants = ["jobs.run", "apps.call", "agents.run", "intelligence.use"]

// Planner runs agents and may call other apps. Notes runs a worker for its jobs. With `always`, Notes asks the owner
// on every call of either operation.
const seedApps = Effect.fnUntraced(function*(always = false) {
  const planner = yield* seedInstallation({
    slug: "planner",
    grants: plannerGrants,
    features: ["postgres"],
    manifest: {
      id: "planner",
      profile: "background",
      capabilities: { required: plannerGrants, optional: [] },
      intelligence: [{
        role: "assistant",
        title: "Assist",
        modes: ["text", "structured"],
        streaming: true,
        tools: false
      }]
    }
  })
  const notes = yield* seedNotes(planner.owner, always)
  const worker = yield* installedWorker(notes.installation, notes.token)
  const principal: Principal = {
    owner: planner.actor.id,
    apps: [planner.installation.id],
    fresh: false,
    trace: randomUUID()
  }

  // Grants planner the operation as an owner review would, pinning the publisher and contract.
  const link = Effect.fnUntraced(function*(name: "create" | "find") {
    const target = { provider: notes.installation.slug, kind: "operation" as const, name, version: 1 }
    const [row] = yield* planner.db.insert(appLinks).values({
      caller: planner.installation.id,
      ...target,
      publisher: notes.installation.publisher,
      contract: contract(notes.installation.release.manifest, target),
      mode: "allow",
      state: "granted",
      grantedAt: 0
    }).returning()
    if (!row) return yield* Effect.die("The link was not stored")

    return row
  })

  const grant = (name: "create" | "find") =>
    OperationGrant.make({ app: notes.installation.slug, operation: name, version: 1 })

  // A running agent run of planner's agent, as admission records it. A provider run stands only while it does.
  const agentRun = Effect.fnUntraced(function*() {
    const agent = AgentId.make(randomUUID())
    const id = AgentRunId.make(randomUUID())
    const owner = principal.owner
    const environment = yield* deployment
    const now = yield* Clock.currentTimeMillis

    yield* planner.db.insert(controls).values({ owner }).onConflictDoNothing()
    yield* planner.db.insert(definitions).values({
      id: agent,
      owner,
      environment,
      app: planner.installation.id,
      revision: 1,
      active: true,
      policy: { ...policy, grants: [grant("create"), grant("find")] },
      created: now
    })
    const [{ epoch }] = yield* planner.db.select({ epoch: controls.epoch }).from(controls).where(
      eq(controls.owner, owner)
    )
    yield* planner.db.insert(agentRuns).values({
      id,
      owner,
      environment,
      app: planner.installation.id,
      agent,
      revision: 1,
      grants: [grant("create"), grant("find")],
      pins: {},
      epoch,
      key: randomUUID(),
      digest: randomUUID(),
      status: "running",
      budget: 1000,
      due: now,
      created: now,
      updated: now,
      deadline: now + 3600000,
      expires: now + 3600000
    })

    return id
  })

  // The agent's tool call, as a model turn records it, with a fresh run and key unless a step repeats one.
  const invoke = Effect.fnUntraced(
    function*(name: "create" | "find", step = 1, run?: string, key = randomUUID()) {
      return yield* Operations.call(
        principal,
        { app: planner.installation.id, run: run ?? (yield* agentRun()), step },
        [grant(name)],
        {
          _tag: "operation",
          app: notes.installation.slug,
          operation: name,
          version: 1,
          input: { title: "Agenda" },
          key: "agent." + key + "." + step
        }
      )
    }
  )

  const runsOfNotes = planner.db.select().from(runs).where(eq(runs.app, notes.installation.id))

  return { planner, notes, worker, principal, link, grant, agentRun, invoke, runsOfNotes }
})

layer(Postgres.layer, { timeout: "90 seconds" })("Agent tools from provided operations", (it) => {
  it.effect("list an operation as a tool only while the agent's app holds its link", () =>
    inRuntime(Effect.gen(function*() {
      const { planner, notes, link, grant } = yield* seedApps()

      assert.deepStrictEqual(yield* Operations.list(planner.installation.id, [grant("create")]), [])

      yield* link("create")

      assert.containsSubset(yield* Operations.list(planner.installation.id, [grant("create")]), [{
        name: notes.installation.slug + ".create",
        title: "Create a note",
        risk: "write"
      }])
    })))

  it.effect("return a read's output once the provider completes it", () =>
    inRuntime(Effect.gen(function*() {
      const { worker, link, invoke, runsOfNotes } = yield* seedApps()
      yield* link("find")

      const done = yield* Deferred.make<void>()
      const waiting = yield* invoke("find").pipe(Effect.ensuring(Deferred.succeed(done, undefined)), Effect.forkChild)
      yield* eventually(Effect.map(runsOfNotes, (rows) => rows.length === 1))

      const [run] = yield* runsOfNotes
      assert.containsSubset(yield* worker.claim, { id: run!.id })
      yield* worker.poll({ _tag: "Complete", id: run!.id, generation: 1, output: { id: "n1" } })

      yield* eventually(Effect.gen(function*() {
        yield* TestClock.adjust("1 second")
        return yield* Deferred.isDone(done)
      }))
      assert.containsSubset(yield* Fiber.join(waiting), { status: "completed", output: { id: "n1" } })
    })))

  it.effect("deny the tool after its link is revoked, and stop the call it already made", () =>
    inRuntime(Effect.gen(function*() {
      const { planner, worker, principal, link, grant, invoke, runsOfNotes } = yield* seedApps()
      const granted = yield* link("create")

      const made = yield* invoke("create")
      assert.strictEqual(made.status, "waiting_approval")

      yield* planner.db.transaction((tx) =>
        revoke(planner.installation.id, granted.id, granted.revision).pipe(asRequest({ ...planner.request, tx }))
      )

      yield* invoke("create", 2).pipe(expectFailure({ _tag: "IntegrationError", reason: "Denied" }))
      assert.deepStrictEqual(yield* Operations.list(planner.installation.id, [grant("create")]), [])

      // Even the owner's approval cannot release the call made under the revoked link.
      const [pending] = yield* list(principal.owner)
      if (!pending) return yield* Effect.die("No approval was requested")
      yield* decide(pending.id, principal.owner, pending.digest, "approve")

      assert.isNull(yield* worker.claim)
      assert.containsSubset((yield* runsOfNotes)[0], { status: "failed", failure: "Denied" })
    })))

  it.effect("hold an agent's write for the owner's approval, then run it and resume the agent with its output", () =>
    inRuntime(Effect.gen(function*() {
      const { planner, worker, principal, link, agentRun, invoke, runsOfNotes } = yield* seedApps()
      const granted = yield* link("create")
      const agent = yield* agentRun()
      const key = randomUUID()

      const made = yield* invoke("create", 1, agent, key)
      assert.strictEqual(made.status, "waiting_approval")

      const [run] = yield* runsOfNotes
      assert.containsSubset(run, {
        status: "waiting_approval",
        checkpoint: {
          _tag: "AgentProof",
          caller: planner.installation.id,
          link: granted.id,
          linkRevision: granted.revision,
          operation: { name: "create", version: 1 },
          write: true
        }
      })
      assert.isNull(yield* worker.claim)

      const [pending] = yield* list(principal.owner)
      if (!pending) return yield* Effect.die("No approval was requested")
      yield* decide(pending.id, principal.owner, pending.digest, "approve")

      const lease = yield* worker.claim
      assert.containsSubset(lease, {
        id: run!.id,
        caller: {
          installation: planner.installation.id,
          app: planner.installation.release.manifest.id,
          operation: "create",
          version: 1
        }
      })
      const { generation } = yield* Schema.decodeUnknownEffect(Schema.Struct({ generation: Schema.Int }))(lease)
      yield* worker.poll({ _tag: "Complete", id: run!.id, generation, output: { id: "n1" } })

      // The agent's next step repeats the pending call, which finds the approved run and reads its output.
      assert.deepStrictEqual(yield* invoke("create", 1, agent, key), {
        status: "completed",
        run: run!.id,
        output: { id: "n1" }
      })
      assert.lengthOf(yield* runsOfNotes, 1)
    })))
  // The whole loop: the model asks for the tool, the owner approves the held call, the provider completes it and the
  // agent resumes with the result. A second run is cancelled while it waits, which cancels its held call.
  it.effect("resume an agent with the output of a call the owner approved, and cancel a waiting call with its run", () =>
    Effect.gen(function*() {
      // The pass reads the live clock for its model calls, so the run's deadline must count from live time too.
      yield* TestClock.setTime(yield* TestClock.withLive(Clock.currentTimeMillis))
      const { services } = yield* receiver
      yield* inRuntime(
        Effect.gen(function*() {
          const { planner, worker, principal, link, grant, runsOfNotes } = yield* seedApps()
          const owner = { ...principal, fresh: true }
          const app = planner.installation.id
          yield* link("create")

          yield* configure(owner, {
            name: "local",
            model: "tool-agent",
            provider: "ollama",
            enabled: true,
            apps: [],
            aliases: [],
            roles: [{ app, role: "assistant" }],
            modes: ["text", "structured"],
            privacy: ["private"],
            context: 4096,
            maxTokens: 256,
            streaming: true,
            pricing: { revision: 1, input: 1000000, output: 1000000 }
          })
          const agent = yield* save(owner, {
            app,
            definition: { ...policy, profile: "assistant", grants: [grant("create")] }
          })
          const pass = TestClock.withLive(agentPass([])).pipe(
            Effect.provide(
              agentWorker([]).pipe(Layer.provideMerge(WorkflowEngine.layerMemory), Layer.provideMerge(services))
            )
          )
          const submit = Effect.gen(function*() {
            const { id } = yield* AgentRuns.submit(owner, app, agent.id, {
              task: "File the agenda",
              key: randomUUID(),
              revision: agent.revision
            })
            for (
              let index = 0;
              index < 4 && (yield* AgentRuns.inspect(owner, id)).status !== "waiting_approval";
              index++
            ) {
              yield* pass
            }

            const view = yield* AgentRuns.inspect(owner, id)
            assert.strictEqual(view.status, "waiting_approval", view.reason ?? "")
            if (!view.call) return yield* Effect.die("The run holds no provider call")

            return { id, call: view.call }
          })
          const approved = yield* submit
          const [pending] = yield* list(principal.owner)
          if (pending?.run !== approved.call) return yield* Effect.die("No approval was requested for the call")
          yield* decide(pending.id, principal.owner, pending.digest, "approve")

          const lease = yield* worker.claim
          const { generation } = yield* Schema.decodeUnknownEffect(Schema.Struct({ generation: Schema.Int }))(lease)
          yield* worker.poll({ _tag: "Complete", id: approved.call, generation, output: { id: "n1" } })
          for (
            let index = 0;
            index < 4 && (yield* AgentRuns.inspect(owner, approved.id)).status !== "completed";
            index++
          ) {
            yield* pass
          }

          assert.containsSubset(yield* AgentRuns.inspect(owner, approved.id), { status: "completed", answer: "Filed" })
          const recorded = yield* planner.db.select().from(steps).where(eq(steps.run, approved.id))
          assert.isTrue(recorded.some((step) => step.kind === "tool" && step.reference === approved.call))

          const cancelled = yield* submit
          yield* AgentRuns.cancel(owner, cancelled.id)

          const held = (yield* runsOfNotes).find((row) => row.id === cancelled.call)
          assert.strictEqual(held?.status, "cancelled")
          assert.lengthOf(yield* list(principal.owner), 0)
          assert.isNull(yield* worker.claim)
        }).pipe(Effect.provide(services))
      )
    }))

  it.effect("hold an agent's read of an operation that always asks, though the link allows it", () =>
    inRuntime(Effect.gen(function*() {
      const { worker, principal, link, invoke, runsOfNotes } = yield* seedApps(true)
      yield* link("find")

      assert.strictEqual((yield* invoke("find")).status, "waiting_approval")
      assert.isNull(yield* worker.claim)
      assert.lengthOf(yield* list(principal.owner), 1)
      assert.containsSubset((yield* runsOfNotes)[0], { status: "waiting_approval" })
    })))

  it.effect("never run a provider call once its agent run ends, even after the owner approves it", () =>
    inRuntime(Effect.gen(function*() {
      const { planner, worker, principal, link, agentRun, invoke, runsOfNotes } = yield* seedApps()
      yield* link("create")
      const agent = yield* agentRun()

      assert.strictEqual((yield* invoke("create", 1, agent)).status, "waiting_approval")

      // The run ends on a path that cancels nothing else, so only the provider's lease check can stop the call.
      yield* planner.db.update(agentRuns).set({ status: "timed_out" }).where(eq(agentRuns.id, agent))
      const [pending] = yield* list(principal.owner)
      if (!pending) return yield* Effect.die("No approval was requested")
      yield* decide(pending.id, principal.owner, pending.digest, "approve")

      assert.isNull(yield* worker.claim)
      assert.containsSubset((yield* runsOfNotes)[0], { status: "failed", failure: "Denied" })
    })))

  it.effect("cancel the provider call an agent run waits on when the owner cancels the agent run or stops agents", () =>
    inRuntime(Effect.gen(function*() {
      const { planner, worker, principal, link, agentRun, invoke, runsOfNotes } = yield* seedApps()
      yield* link("create")
      const wait = Effect.fnUntraced(function*() {
        const agent = yield* agentRun()
        const made = yield* invoke("create", 1, agent)
        if (made.status !== "waiting_approval") return yield* Effect.die("The call was not held")
        const { run } = made
        yield* planner.db.update(agentRuns).set({ status: "waiting_approval", call: run }).where(
          eq(agentRuns.id, agent)
        )

        return { agent, run }
      })
      const statusOf = (id: string) => Effect.map(runsOfNotes, (rows) => rows.find((row) => row.id === id)?.status)

      const cancelled = yield* wait()
      yield* AgentRuns.cancel(principal, cancelled.agent)
      assert.strictEqual(yield* statusOf(cancelled.run), "cancelled")

      const stopped = yield* wait()
      yield* AgentRuns.stop({ ...principal, fresh: true }, true)
      assert.strictEqual(yield* statusOf(stopped.run), "cancelled")

      assert.lengthOf(yield* list(principal.owner), 0)
      assert.isNull(yield* worker.claim)
    })))
})
