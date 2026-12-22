/**
 * Calls between installed apps: a granted call runs the provider's job for the owner, and Core checks the grant where
 * the call enters, on every lease step of the provider run and before it releases the output.
 */
import { assert, layer } from "@effect/vitest"
import { revoke } from "@envoyos/applications/Links"
import { appLinks } from "@envoyos/applications/Schema"
import { contract } from "@envoyos/applications/Uses"
import { blockedCapabilities } from "@envoyos/database/schema/Workloads"
import { client } from "@envoyos/runtime/Apps"
import { make } from "@envoyos/sdk/Jobs"
import { expectFailure } from "@envoyos/testing/Failures"
import { decide, list } from "@envoyos/workflows/Approvals"
import { approvals, runs } from "@envoyos/workflows/Schema"
import { eq } from "drizzle-orm"
import { Deferred, Effect, Fiber, Schema } from "effect"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { call } from "../../src/modules/applications/Calls.ts"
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
    capabilities: ["apps.call"],
    input: Schema.Struct({ title: Schema.String }),
    output: Schema.Struct({ id: Schema.String })
  })

const operation = (name: string, risk: "read" | "write") => ({
  name,
  version: 1,
  job: "item." + name,
  title: name,
  description: "The " + name + " operation",
  risk,
  audiences: ["apps" as const]
})

const grants = ["jobs.run", "apps.call"]

// Every app provides `lookup`, a read, and `save`, a write, and may call other apps from either job.
const seedApp = (slug: string, owner?: Effect.Success<ReturnType<typeof seedInstallation>>["owner"]) =>
  seedInstallation({
    slug,
    name: slug,
    grants,
    features: ["postgres"],
    manifest: {
      id: slug,
      profile: "background",
      jobs: [job("item.lookup"), job("item.save")],
      provides: [operation("lookup", "read"), operation("save", "write")],
      capabilities: { required: grants, optional: [] }
    },
    ...(owner ? { owner } : {})
  })

type App = Effect.Success<ReturnType<typeof seedApp>>

// Seeds `count` apps for one owner, each with a worker.
const seedApps = Effect.fnUntraced(function*(count: number) {
  const first = yield* seedApp("app")
  const rest = yield* Effect.forEach(Array.from({ length: count - 1 }), () => seedApp("app", first.owner))

  return yield* Effect.forEach(
    [first, ...rest],
    (app) => Effect.map(installedWorker(app.installation, app.token), (worker) => ({ ...app, ...worker }))
  )
})

// Grants `caller` the provider's operation as an owner review would, pinning the publisher and contract.
const grant = Effect.fnUntraced(function*(caller: App, provider: App, name: string, mode: "allow" | "ask" = "allow") {
  const link = { provider: provider.installation.slug, kind: "operation" as const, name, version: 1 }
  const [row] = yield* caller.db.insert(appLinks).values({
    caller: caller.installation.id,
    ...link,
    publisher: provider.installation.publisher,
    contract: contract(provider.installation.release.manifest, link),
    mode,
    state: "granted",
    grantedAt: 0
  }).returning()
  if (!row) return yield* Effect.die("The link was not stored")

  return row
})

const target = (provider: App, name: string) => provider.installation.slug + "/" + name + "@1"

const request = (waitMs = 0, key: string = randomUUID()) => ({
  action: "call",
  key,
  input: { title: "Agenda" },
  waitMs
})

const runsOf = (app: App) => app.db.select().from(runs).where(eq(runs.app, app.installation.id))

// A call from a worker lease, through the worker route, answering the route's JSON body.
const callFrom = Effect.fnUntraced(
  function*(worker: App & Effect.Success<ReturnType<typeof installedWorker>>, lease: unknown, resource: string) {
    const { id, generation } = yield* Schema.decodeUnknownEffect(
      Schema.Struct({ id: Schema.String, generation: Schema.Int })
    )(
      lease
    )
    const response = yield* worker.post({
      _tag: "Service",
      capability: "apps.call",
      resource,
      payload: request(),
      id,
      generation
    })
    assert.strictEqual(response.status, 200)

    return yield* Effect.promise(() => response.json())
  }
)

layer(Postgres.layer, { timeout: "90 seconds" })("Calls between apps", (it) => {
  it.effect("return a granted read's output through the runtime client, under an AppCallProof", () =>
    inRuntime(Effect.gen(function*() {
      const [planner, notes] = yield* seedApps(2)
      const link = yield* grant(planner, notes, "lookup")
      const owner = planner.actor.id
      const services = yield* Effect.context<Effect.Services<ReturnType<typeof call>>>()
      const apps = client((resource, payload) =>
        call(planner.installation, owner, resource, payload).pipe(
          Effect.catchTag("ServiceError", (error) => Effect.succeed({ failure: error.reason })),
          Effect.orDie,
          Effect.provideContext(services)
        )
      )

      const done = yield* Deferred.make<void>()
      const waiting = yield* apps.call(notes.installation.slug, "lookup", 1, { title: "Agenda" }, { key: "agenda" })
        .pipe(
          Effect.ensuring(Deferred.succeed(done, undefined)),
          Effect.forkChild
        )
      yield* eventually(Effect.map(runsOf(notes), (rows) => rows.length === 1))

      const lease = yield* notes.claim
      assert.containsSubset(lease, {
        caller: {
          installation: planner.installation.id,
          app: planner.installation.slug,
          operation: "lookup",
          version: 1
        }
      })
      const [run] = yield* runsOf(notes)
      assert.deepStrictEqual(run?.checkpoint, {
        _tag: "AppCallProof",
        caller: planner.installation.id,
        link: link.id,
        linkRevision: link.revision,
        operation: "lookup@1",
        write: false,
        chain: [planner.installation.id]
      })

      yield* notes.poll({ _tag: "Complete", id: run!.id, generation: 1, output: { id: "n1" } })
      yield* eventually(Effect.gen(function*() {
        yield* TestClock.adjust("1 second")
        return yield* Deferred.isDone(done)
      }))

      assert.containsSubset(yield* Fiber.join(waiting), { status: "succeeded", output: { id: "n1" } })
      assert.containsSubset(
        yield* apps.inspect({ provider: notes.installation.slug, name: "lookup", version: 1, run: run!.id }),
        { status: "succeeded", output: { id: "n1" } }
      )
    })))

  it.effect("refuse a call built against another contract before it submits", () =>
    inRuntime(Effect.gen(function*() {
      const [planner, notes] = yield* seedApps(2)
      const link = yield* grant(planner, notes, "lookup")
      const resource = target(notes, "lookup")

      yield* call(planner.installation, planner.actor.id, resource, { ...request(), contract: "0".repeat(64) }).pipe(
        expectFailure({ _tag: "ServiceError", reason: "Conflict" })
      )
      assert.lengthOf(yield* runsOf(notes), 0)

      const built = yield* call(planner.installation, planner.actor.id, resource, {
        ...request(),
        contract: link.contract
      })
      assert.strictEqual(built.status, "running")
    })))

  it.effect("deny a call without a link and create no run", () =>
    inRuntime(Effect.gen(function*() {
      const [planner, notes] = yield* seedApps(2)

      yield* call(planner.installation, planner.actor.id, target(notes, "lookup"), request()).pipe(
        expectFailure({ _tag: "ServiceError", reason: "Denied" })
      )

      assert.lengthOf(yield* runsOf(notes), 0)
    })))

  it.effect("stop a running provider job at its next renewal after a revocation, and never release its output", () =>
    inRuntime(Effect.gen(function*() {
      const [planner, notes] = yield* seedApps(2)
      const link = yield* grant(planner, notes, "lookup")
      const owner = planner.actor.id
      const resource = target(notes, "lookup")

      const { run } = yield* call(planner.installation, owner, resource, request())
      assert.containsSubset(yield* notes.claim, { id: run })

      yield* planner.db.transaction((tx) =>
        revoke(planner.installation.id, link.id, link.revision).pipe(asRequest({ ...planner.request, tx }))
      )

      yield* notes.poll({ _tag: "Renew", id: run, generation: 1 }).pipe(
        expectFailure({ _tag: "JobError", reason: "Denied" })
      )
      yield* notes.poll({ _tag: "Complete", id: run, generation: 1, output: { id: "n1" } }).pipe(
        expectFailure({ _tag: "JobError", reason: "Denied" })
      )
      yield* call(planner.installation, owner, resource, { action: "inspect", run }).pipe(
        expectFailure({ _tag: "ServiceError", reason: "Denied" })
      )
    })))

  it.effect("hold a write on an `ask` link for approval, and not release it on an approval of another input", () =>
    inRuntime(Effect.gen(function*() {
      const [planner, notes] = yield* seedApps(2)
      yield* grant(planner, notes, "save", "ask")
      const owner = planner.actor.id

      const { run, status } = yield* call(planner.installation, owner, target(notes, "save"), request())
      assert.strictEqual(status, "waiting_approval")

      const [pending] = yield* list(owner)
      if (!pending) return yield* Effect.die("No approval was requested")
      yield* decide(pending.id, owner, "another-input", "approve").pipe(
        expectFailure({ _tag: "JobError", reason: "Denied" })
      )
      assert.isNull(yield* notes.claim)

      // An approval recorded for a different action digest cannot release the run either.
      yield* planner.db.update(approvals).set({ decision: "approve", decided: 1, digest: "another-input" }).where(
        eq(approvals.id, pending.id)
      )
      yield* planner.db.update(runs).set({ status: "waiting_capacity", generation: 2 }).where(eq(runs.id, run))

      assert.isNull(yield* notes.claim)
      assert.containsSubset((yield* runsOf(notes))[0], { status: "failed", failure: "Denied" })
    })))

  it.effect("run a granted write on an `allow` link without approval", () =>
    inRuntime(Effect.gen(function*() {
      const [planner, notes] = yield* seedApps(2)
      yield* grant(planner, notes, "save")

      const { run, status } = yield* call(planner.installation, planner.actor.id, target(notes, "save"), request())

      assert.strictEqual(status, "running")
      assert.containsSubset(yield* notes.claim, { id: run })
    })))

  it.effect("refuse a call back to an app already on the chain", () =>
    inRuntime(Effect.gen(function*() {
      const [planner, notes] = yield* seedApps(2)
      yield* grant(planner, notes, "lookup")
      yield* grant(notes, planner, "lookup")

      yield* call(planner.installation, planner.actor.id, target(notes, "lookup"), request())

      assert.deepStrictEqual(yield* callFrom(notes, yield* notes.claim, target(planner, "lookup")), {
        value: { failure: "Denied" }
      })
      assert.lengthOf(yield* runsOf(planner), 0)
    })))

  it.effect("refuse a fourth hop", () =>
    inRuntime(Effect.gen(function*() {
      const apps = yield* seedApps(5)
      for (const [index, app] of apps.slice(0, 4).entries()) yield* grant(app, apps[index + 1]!, "lookup")
      const [first, second, third, fourth, fifth] = apps as [App, ...Array<typeof apps[number]>]

      yield* call(first.installation, first.actor.id, target(second!, "lookup"), request())
      assert.containsSubset(yield* callFrom(second!, yield* second!.claim, target(third!, "lookup")), {
        value: { status: "running" }
      })
      assert.containsSubset(yield* callFrom(third!, yield* third!.claim, target(fourth!, "lookup")), {
        value: { status: "running" }
      })
      assert.containsSubset((yield* runsOf(fourth!))[0]?.checkpoint, {
        chain: apps.slice(0, 3).map((app) => app.installation.id)
      })

      assert.deepStrictEqual(yield* callFrom(fourth!, yield* fourth!.claim, target(fifth!, "lookup")), {
        value: { failure: "Denied" }
      })
      assert.lengthOf(yield* runsOf(fifth!), 0)
    })))

  it.effect("run a key once", () =>
    inRuntime(Effect.gen(function*() {
      const [planner, notes] = yield* seedApps(2)
      yield* grant(planner, notes, "lookup")
      const repeat = request(0, "agenda")

      const first = yield* call(planner.installation, planner.actor.id, target(notes, "lookup"), repeat)
      const second = yield* call(planner.installation, planner.actor.id, target(notes, "lookup"), repeat)

      assert.strictEqual(second.run, first.run)
      assert.lengthOf(yield* runsOf(notes), 1)
    })))

  it.effect("deny a granted call while the kill switch blocks the provider", () =>
    inRuntime(Effect.gen(function*() {
      const [planner, notes] = yield* seedApps(2)
      yield* grant(planner, notes, "lookup")
      const queued = yield* call(planner.installation, planner.actor.id, target(notes, "lookup"), request())

      yield* planner.db.insert(blockedCapabilities).values({ app: notes.installation.id, capability: "apps" })

      yield* call(planner.installation, planner.actor.id, target(notes, "lookup"), request()).pipe(
        expectFailure({ _tag: "ServiceError", reason: "Denied" })
      )
      assert.isNull(yield* notes.claim)
      assert.deepStrictEqual((yield* runsOf(notes)).map((row) => [row.id, row.status, row.failure]), [[
        queued.run,
        "failed",
        "Denied"
      ]])
    })))

  it.effect("reject output that breaks the operation's schema at completion", () =>
    inRuntime(Effect.gen(function*() {
      const [planner, notes] = yield* seedApps(2)
      yield* grant(planner, notes, "lookup")
      const resource = target(notes, "lookup")

      const { run } = yield* call(planner.installation, planner.actor.id, resource, request())
      assert.containsSubset(yield* notes.claim, { id: run })

      const response = yield* notes.post({ _tag: "Complete", id: run, generation: 1, output: { id: 0 } })

      assert.strictEqual(response.status, 422)
      assert.deepStrictEqual(
        yield* call(planner.installation, planner.actor.id, resource, { action: "inspect", run }),
        {
          run,
          status: "failed"
        }
      )
    })))
})
