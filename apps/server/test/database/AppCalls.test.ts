/**
 * Calls between installed apps: a granted call runs the provider's job for the owner, and Core checks the grant where
 * the call enters, on every lease step of the provider run and before it releases the output.
 */
import { assert, layer } from "@effect/vitest"
import { revoke } from "@envoyos/applications/Links"
import { installations } from "@envoyos/applications/Schema"
import { blockedCapabilities } from "@envoyos/database/schema/Workloads"
import { client } from "@envoyos/runtime/Apps"
import { expectFailure } from "@envoyos/testing/Failures"
import { decide, list } from "@envoyos/workflows/Approvals"
import { cancel } from "@envoyos/workflows/Runs"
import { approvals, runs } from "@envoyos/workflows/Schema"
import { eq } from "drizzle-orm"
import { Clock, Deferred, Effect, Fiber } from "effect"
import { TestClock } from "effect/testing"

import { call } from "../../src/modules/applications/Calls.ts"
import { changeLink } from "../../src/modules/applications/LinkChanges.ts"
import { eventually } from "../fixtures/Eventually.ts"
import {
  type App,
  callFrom,
  grant,
  request,
  runsOf,
  seedApp,
  seedApps,
  target,
  withWorker
} from "../fixtures/LinkedApps.ts"
import { asRequest } from "../fixtures/Request.ts"
import { Postgres } from "../setup/Postgres.ts"

// Planner and a Notes whose operations always ask the owner, whatever the caller's link allows.
const askingApps = Effect.gen(function*() {
  const planner = yield* seedApp("app")
  const notes = yield* seedApp("app", planner.owner, {
    manifest: {
      provides: (["lookup", "save"] as const).map((name) => ({
        name,
        version: 1,
        job: "item." + name,
        title: name,
        description: "The " + name + " operation",
        risk: name === "save" ? "write" as const : "read" as const,
        approval: "always" as const,
        audiences: ["apps" as const]
      }))
    }
  })

  return yield* Effect.forEach([planner, notes], withWorker)
})

const inRuntime = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.flatMap(Postgres, ({ runtime }) => Effect.provide(effect, runtime))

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
          app: planner.installation.release.manifest.id,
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
        operation: { name: "lookup", version: 1 },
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

  it.effect("withdraw the queued calls and expire the pending approvals of a link the owner revokes", () =>
    inRuntime(Effect.gen(function*() {
      const [planner, notes] = yield* seedApps(2)
      const asked = yield* grant(planner, notes, "save", "ask")
      yield* grant(planner, notes, "lookup")
      const owner = planner.actor.id
      yield* call(planner.installation, owner, target(notes, "save"), request())
      const queued = yield* call(planner.installation, owner, target(notes, "lookup"), request())
      const [pending] = yield* list(owner)
      if (!pending) return yield* Effect.die("No approval was requested")

      yield* planner.db.transaction((tx) =>
        changeLink(planner.installation.id, asked.id, { action: "revoke", revision: asked.revision }).pipe(
          asRequest({ ...planner.request, tx })
        )
      )

      assert.isEmpty(yield* list(owner))
      const [expired] = yield* planner.db.select().from(approvals).where(eq(approvals.id, pending.id))
      assert.isAtMost(expired!.expires, yield* Clock.currentTimeMillis)
      const status = new Map((yield* runsOf(notes)).map((row) => [row.id, row.status]))
      assert.strictEqual(status.get(pending.run), "cancelled")
      // The lookup runs under another link, which still stands.
      assert.notStrictEqual(status.get(queued.run), "cancelled")
    })))

  it.effect("withdraw the queued calls of a link the owner switches to ask, and keep those waiting for the owner", () =>
    inRuntime(Effect.gen(function*() {
      const [planner, notes] = yield* seedApps(2)
      const link = yield* grant(planner, notes, "lookup")
      const owner = planner.actor.id
      const { run } = yield* call(planner.installation, owner, target(notes, "lookup"), request())

      yield* planner.db.transaction((tx) =>
        changeLink(planner.installation.id, link.id, { action: "mode", mode: "ask", revision: link.revision }).pipe(
          asRequest({ ...planner.request, tx })
        )
      )

      assert.containsSubset((yield* runsOf(notes))[0], { id: run, status: "cancelled" })
      assert.isNull(yield* notes.claim)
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
  it.effect("hold a call to an operation that always asks on an `allow` link, for this exact input only", () =>
    inRuntime(Effect.gen(function*() {
      const [planner, notes] = yield* askingApps
      yield* grant(planner, notes, "lookup")
      const owner = planner.actor.id

      const { run, status } = yield* call(planner.installation, owner, target(notes, "lookup"), request())
      assert.strictEqual(status, "waiting_approval")
      assert.isNull(yield* notes.claim)

      const [pending] = yield* list(owner)
      if (!pending) return yield* Effect.die("No approval was requested")
      yield* decide(pending.id, owner, "another-input", "approve").pipe(
        expectFailure({ _tag: "JobError", reason: "Denied" })
      )
      assert.isNull(yield* notes.claim)

      yield* decide(pending.id, owner, pending.digest, "approve")
      assert.containsSubset(yield* notes.claim, { id: run })
    })))

  it.effect("keep holding a queued call after a provider update drops `approval`", () =>
    inRuntime(Effect.gen(function*() {
      const [planner, notes] = yield* askingApps
      yield* grant(planner, notes, "lookup")
      const owner = planner.actor.id

      const { run } = yield* call(planner.installation, owner, target(notes, "lookup"), request())
      const { manifest } = notes.installation.release
      yield* planner.db.update(installations).set({
        revision: notes.installation.revision + 1,
        release: {
          ...notes.installation.release,
          manifest: { ...manifest, provides: (manifest.provides ?? []).map(({ approval: _, ...item }) => item) }
        }
      }).where(eq(installations.id, notes.installation.id))

      const [pending] = yield* list(owner)
      if (!pending) return yield* Effect.die("No approval was requested")
      yield* decide(pending.id, owner, pending.digest, "approve")

      // The run was queued for the earlier release, so no worker of the updated one receives it.
      assert.isNull(yield* notes.claim)
      assert.deepStrictEqual((yield* runsOf(notes)).map((row) => [row.id, row.status]), [[run, "waiting_capacity"]])
    })))

  it.effect("cancel the provider run a caller's run started when the owner cancels the caller", () =>
    inRuntime(Effect.gen(function*() {
      const [mail, planner, notes] = yield* seedApps(3)
      yield* grant(mail, planner, "lookup")
      yield* grant(planner, notes, "lookup")
      const owner = planner.actor.id

      // Mail calls planner, and planner's run calls Notes under its own lease.
      yield* call(mail.installation, owner, target(planner, "lookup"), request())
      const [caller] = yield* runsOf(planner)
      yield* callFrom(planner, yield* planner.claim, target(notes, "lookup"))
      const [provider] = yield* runsOf(notes)
      assert.strictEqual(provider?.parent, caller!.id)

      yield* cancel(caller!.id, owner)

      assert.containsSubset((yield* runsOf(notes))[0], { status: "cancelled" })
    })))

  it.effect("stop a provider run at its next renewal once the run that called it ends", () =>
    inRuntime(Effect.gen(function*() {
      const [mail, planner, notes] = yield* seedApps(3)
      yield* grant(mail, planner, "lookup")
      yield* grant(planner, notes, "lookup")
      const owner = planner.actor.id

      yield* call(mail.installation, owner, target(planner, "lookup"), request())
      const [caller] = yield* runsOf(planner)
      yield* callFrom(planner, yield* planner.claim, target(notes, "lookup"))
      const [provider] = yield* runsOf(notes)
      assert.containsSubset(yield* notes.claim, { id: provider!.id })

      // The caller times out, which cancels nothing else, so only the provider's lease check can stop the call.
      yield* planner.db.update(runs).set({ status: "timed_out" }).where(eq(runs.id, caller!.id))

      yield* notes.poll({ _tag: "Renew", id: provider!.id, generation: 1 }).pipe(
        expectFailure({ _tag: "JobError", reason: "Denied" })
      )
    })))
})
