/**
 * Agents use operations other apps provide as tools. The agent's app must hold a granted link to the operation, the
 * grant `apps.call` uses, and Core checks it when it lists the tool, when the agent calls it and on every lease step
 * of the provider run.
 */
import { assert, layer } from "@effect/vitest"
import * as Operations from "@envoyos/agents/Operations"
import { revoke } from "@envoyos/applications/Links"
import { appLinks } from "@envoyos/applications/Schema"
import { contract } from "@envoyos/applications/Uses"
import type { Principal } from "@envoyos/integrations/Authority"
import { OperationGrant } from "@envoyos/protocol/Agents"
import { make } from "@envoyos/sdk/Jobs"
import { expectFailure } from "@envoyos/testing/Failures"
import { decide, list } from "@envoyos/workflows/Approvals"
import { runs } from "@envoyos/workflows/Schema"
import { eq } from "drizzle-orm"
import { Deferred, Effect, Fiber, Schema } from "effect"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { eventually } from "../fixtures/Eventually.ts"
import { seedInstallation } from "../fixtures/Installation.ts"
import { installedWorker } from "../fixtures/InstalledWorker.ts"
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
const seedNotes = (owner?: Effect.Success<ReturnType<typeof seedInstallation>>["owner"]) =>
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
        audiences: ["apps" as const, "agents" as const]
      })),
      capabilities: { required: ["jobs.run"], optional: [] }
    },
    ...(owner ? { owner } : {})
  })

const plannerGrants = ["jobs.run", "apps.call", "agents.run", "intelligence.use"]

// Planner runs agents and may call other apps. Notes runs a worker for its jobs.
const seedApps = Effect.gen(function*() {
  const planner = yield* seedInstallation({
    slug: "planner",
    grants: plannerGrants,
    features: ["postgres"],
    manifest: { id: "planner", profile: "background", capabilities: { required: plannerGrants, optional: [] } }
  })
  const notes = yield* seedNotes(planner.owner)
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

  // The agent's tool call, as a model turn records it, with a fresh run and key unless a step repeats one.
  const invoke = (name: "create" | "find", step = 1, run: string = randomUUID(), key = randomUUID()) =>
    Operations.call(principal, { app: planner.installation.id, run, step }, [grant(name)], {
      _tag: "operation",
      app: notes.installation.slug,
      operation: name,
      version: 1,
      input: { title: "Agenda" },
      key: "agent." + key + "." + step
    })

  const runsOfNotes = planner.db.select().from(runs).where(eq(runs.app, notes.installation.id))

  return { planner, notes, worker, principal, link, grant, invoke, runsOfNotes }
})

layer(Postgres.layer, { timeout: "90 seconds" })("Agent tools from provided operations", (it) => {
  it.effect("list an operation as a tool only while the agent's app holds its link", () =>
    inRuntime(Effect.gen(function*() {
      const { planner, notes, link, grant } = yield* seedApps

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
      const { worker, link, invoke, runsOfNotes } = yield* seedApps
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
      const { planner, worker, principal, link, grant, invoke, runsOfNotes } = yield* seedApps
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
      const { planner, worker, principal, link, invoke, runsOfNotes } = yield* seedApps
      const granted = yield* link("create")
      const agentRun = randomUUID()
      const key = randomUUID()

      const made = yield* invoke("create", 1, agentRun, key)
      assert.strictEqual(made.status, "waiting_approval")

      const [run] = yield* runsOfNotes
      assert.containsSubset(run, {
        status: "waiting_approval",
        checkpoint: {
          _tag: "AgentProof",
          caller: planner.installation.id,
          link: granted.id,
          linkRevision: granted.revision,
          operation: "create@1",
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
      assert.deepStrictEqual(yield* invoke("create", 1, agentRun, key), {
        status: "completed",
        run: run!.id,
        output: { id: "n1" }
      })
      assert.lengthOf(yield* runsOfNotes, 1)
    })))
})
