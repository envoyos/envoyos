/**
 * Planning, installing, updating, disabling, removing and purging an app through the deployment commands.
 */
import { assert, describe, layer } from "@effect/vitest"
import { decide } from "@envoyos/applications/Access"
import { change, listActive, requireCredential } from "@envoyos/applications/Registry"
import { expectFailure } from "@envoyos/testing/Failures"
import { type Run, runs } from "@envoyos/workflows/Schema"
import { Effect, Schema } from "effect"
import { randomUUID } from "node:crypto"

import { homeApps } from "../../src/modules/system/Dashboard.ts"
import { deployment, desktop, publisher } from "../fixtures/Deployment.ts"
import { Postgres } from "../setup/Postgres.ts"

const inRuntime = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.flatMap(Postgres, ({ runtime }) => Effect.provide(effect, runtime))

const operationId = Schema.decodeUnknownEffect(Schema.Struct({ operation: Schema.String }))

layer(Postgres.layer, { timeout: "90 seconds" })("Installation lifecycle", (it) => {
  describe("static utilities", () => {
    const tool = publisher("utility")("1.0.0", true)
    // A plan that failed while it applied, so nothing was installed.
    const abandon = Effect.fnUntraced(function*(context: Effect.Success<typeof deployment>) {
      const { id, operation } = yield* context.apply(tool)
      yield* context.run({ action: "fail", operation })

      return id
    })
    const installed = Effect.gen(function*() {
      const context = yield* deployment
      const { id, hash, publisher: fingerprint } = yield* context.plan(tool)
      const token = randomUUID()
      const { operation } = yield* context.run({
        action: "apply",
        ...tool,
        id,
        hash,
        publisher: fingerprint,
        credential: token
      }).pipe(Effect.flatMap(operationId))

      return { ...context, id, token, operation }
    })
    const activated = Effect.gen(function*() {
      const context = yield* installed
      for (const step of [1, 2, 3]) yield* context.run({ action: "progress", operation: context.operation, step })
      yield* context.run({ action: "activate", operation: context.operation })

      return context
    })

    it.effect("leaves no app behind when an apply fails and plans the release again under a new id", () =>
      inRuntime(Effect.gen(function*() {
        const context = yield* deployment
        const abandoned = yield* abandon(context)

        assert.deepStrictEqual(yield* context.run({ action: "list" }), [])
        assert.notStrictEqual((yield* context.plan(tool)).id, abandoned)
      })))

    it.effect("refuse an enrollment, since a static app holds no credential", () =>
      inRuntime(Effect.gen(function*() {
        const { run, id, token } = yield* installed

        yield* run({ action: "enroll", id, token }).pipe(expectFailure({ _tag: "Invalid" }))
      })))

    it.effect("appear on home once active and accept no credential", () =>
      inRuntime(Effect.gen(function*() {
        const { transaction, id, token } = yield* activated

        assert.deepStrictEqual((yield* transaction(homeApps())).map((app) => app.origin), [tool.origin])
        yield* transaction(requireCredential(id, token)).pipe(expectFailure({ _tag: "Unauthorized" }))
      })))

    it.effect("refuse a plan for a new version while one is installed", () =>
      inRuntime(Effect.gen(function*() {
        const { run } = yield* activated

        yield* run({ action: "plan", ...publisher("utility")("2.0.0") }).pipe(expectFailure({ _tag: "Conflict" }))
      })))

    it.effect("leave home while disabled", () =>
      inRuntime(Effect.gen(function*() {
        const { run, transaction } = yield* activated

        yield* run({ action: "disable", slug: "utility", revision: 1 })

        assert.deepStrictEqual(yield* transaction(homeApps()), [])
      })))

    it.effect("keep a removed app's id for its next plan until it is purged", () =>
      inRuntime(Effect.gen(function*() {
        const context = yield* activated
        const { run, id } = context
        yield* run({ action: "disable", slug: "utility", revision: 1 })
        yield* run({ action: "remove", slug: "utility", revision: 2 })

        assert.strictEqual(yield* abandon(context), id)
        yield* run({ action: "purge", id, slug: "utility", revision: 3 })
      })))

    // References name only the manifest id, so stored ones would resolve against whoever holds it next.
    it.effect("refuse another publisher's release under a removed app's id until it is purged", () =>
      inRuntime(Effect.gen(function*() {
        const { run, plan, id } = yield* activated
        const impostor = publisher("utility")("1.0.0", true)
        yield* run({ action: "disable", slug: "utility", revision: 1 })
        yield* run({ action: "remove", slug: "utility", revision: 2 })

        yield* plan(impostor).pipe(expectFailure({ _tag: "Conflict", reason: "Publisher" }))
        yield* run({ action: "purge", id, slug: "utility", revision: 3 })
        assert.notStrictEqual((yield* plan(impostor)).id, id)
      })))
  })

  describe("planning", () => {
    const release = publisher("journal", true)("1.0.0")

    it.effect("refuses a release served from the API origin", () =>
      inRuntime(Effect.gen(function*() {
        const { run } = yield* deployment

        yield* run({ action: "plan", ...release, origin: "https://api.os.localhost" }).pipe(
          expectFailure({ _tag: "Invalid" })
        )
      })))

    it.effect("refuses grants without the release's required capability", () =>
      inRuntime(Effect.gen(function*() {
        const { run } = yield* deployment

        yield* run({ action: "plan", ...release, grants: [] }).pipe(expectFailure({ _tag: "Invalid" }))
      })))

    it.effect("refuses a descriptor that no longer matches its signature", () =>
      inRuntime(Effect.gen(function*() {
        const { run } = yield* deployment

        yield* run({
          action: "plan",
          ...release,
          signed: { ...release.signed, descriptor: release.signed.descriptor + " " }
        }).pipe(expectFailure({ _tag: "ReleaseError", reason: "Signature" }))
      })))
  })

  describe("installing", () => {
    const release = publisher("journal", true)("1.0.0")
    const applied = Effect.gen(function*() {
      const context = yield* deployment
      const { id, request, operation } = yield* context.apply(release)

      return { ...context, id, request, operation }
    })

    it.effect("refuses an apply whose grants differ from the plan", () =>
      inRuntime(Effect.gen(function*() {
        const { run, plan } = yield* deployment
        const approved = yield* plan(release)
        const request = { ...release, ...approved, action: "apply", credential: randomUUID() }

        yield* run({ ...request, grants: ["entries.read", "entries.write"] }).pipe(expectFailure({ _tag: "Conflict" }))
      })))

    it.effect("returns the same operation for a repeated apply", () =>
      inRuntime(Effect.gen(function*() {
        const { run, request, operation } = yield* applied

        assert.deepStrictEqual(yield* run(request).pipe(Effect.flatMap(operationId)), { operation })
      })))

    it.effect("refuses to activate before the host reports every step", () =>
      inRuntime(Effect.gen(function*() {
        const { run, operation } = yield* applied

        yield* run({ action: "activate", operation }).pipe(expectFailure({ _tag: "Conflict" }))
      })))

    it.effect("hands out the app's credential once", () =>
      inRuntime(Effect.gen(function*() {
        const { run, id, request } = yield* applied
        const enroll = { action: "enroll", id, token: request.credential }

        yield* run(enroll)

        yield* run(enroll).pipe(expectFailure({ _tag: "Conflict" }))
      })))

    it.effect("refuses the same apply once the app is active", () =>
      inRuntime(Effect.gen(function*() {
        const { run, install } = yield* deployment

        const { apply } = yield* install(release)

        yield* run(apply).pipe(expectFailure({ _tag: "Conflict" }))
      })))

    it.effect("keeps the running version when an update fails", () =>
      inRuntime(Effect.gen(function*() {
        const { run, apply, install, transaction } = yield* deployment
        const journal = publisher("journal", true)
        const first = yield* install(journal("1.0.0"))
        const { operation } = yield* apply(journal("1.1.0"))

        yield* run({ action: "fail", operation })

        const row = yield* transaction(requireCredential(first.id, first.credential))
        assert.strictEqual(row.release.version, "1.0.0")
      })))
  })

  it.effect("lists each app as busy or with the time its next run is due", () =>
    inRuntime(Effect.gen(function*() {
      const { db, actor, run, install } = yield* deployment
      const first = yield* install(publisher("journal", true)("1.0.0"))
      const second = yield* install(publisher("tasks")("1.0.0"))
      const queuedRun = (app: string, status: Run["status"], due: number) => ({
        app,
        job: "demo.echo",
        principal: actor.id,
        key: randomUUID(),
        digest: "digest",
        input: {},
        status,
        created: 1000,
        updated: 1000,
        deadline: 900000,
        due
      })
      yield* db.insert(runs).values([
        queuedRun(first.id, "running", 5000),
        queuedRun(second.id, "queued", 9000),
        queuedRun(second.id, "retrying", 7000),
        queuedRun(second.id, "completed", 1000)
      ])

      const listed = yield* run({ action: "list" }).pipe(
        Effect.flatMap(Schema.decodeUnknownEffect(Schema.Array(Schema.Struct({
          id: Schema.String,
          work: Schema.Struct({ busy: Schema.Boolean, wakeAt: Schema.NullOr(Schema.Number) })
        }))))
      )

      assert.deepStrictEqual(
        listed.map(({ id, work }) => [id, work]).sort(),
        [
          [first.id, { busy: true, wakeAt: null }],
          [second.id, { busy: false, wakeAt: 7000 }]
        ].sort()
      )
    })))

  it.effect("hides an unhealthy app from home and refuses its credential until it recovers", () =>
    inRuntime(Effect.gen(function*() {
      const { run, install, transaction } = yield* deployment
      yield* install(publisher("journal", true)("1.0.0"))
      const tasks = yield* install(publisher("tasks")("1.0.0"))

      yield* run({ action: "health", slug: "tasks", healthy: false, revision: 1 })

      assert.deepStrictEqual(yield* transaction(homeApps()), [{
        id: "journal",
        manifest: "journal",
        name: "journal",
        host: "journal.os.localhost",
        origin: "https://journal.os.localhost",
        desktop
      }])
      yield* transaction(requireCredential(tasks.id, tasks.credential)).pipe(expectFailure({ _tag: "Unauthorized" }))
      yield* run({ action: "health", slug: "tasks", healthy: true, revision: 1 })
      assert.strictEqual((yield* transaction(requireCredential(tasks.id, tasks.credential))).revision, 1)
    })))

  describe("disabling", () => {
    const installed = Effect.gen(function*() {
      const context = yield* deployment
      const journal = yield* context.install(publisher("journal", true)("1.0.0"))
      const tasks = yield* context.install(publisher("tasks")("1.0.0"))

      return { ...context, journal, tasks }
    })

    it.effect("refuses to reset an app whose name the host locked", () =>
      inRuntime(Effect.gen(function*() {
        const { run, transaction, journal } = yield* installed

        yield* run({ action: "lock", slug: "journal", name: "Private", revision: 1 })

        yield* transaction(change(journal.id, { action: "reset", revision: 2 })).pipe(
          expectFailure({ _tag: "Forbidden" })
        )
      })))

    it.effect("refuses a stale revision", () =>
      inRuntime(Effect.gen(function*() {
        const { run } = yield* installed

        yield* run({ action: "disable", slug: "journal", revision: 2 }).pipe(expectFailure({ _tag: "Conflict" }))
      })))

    it.effect("refuses a disabled app's credential and leaves it out of the active apps", () =>
      inRuntime(Effect.gen(function*() {
        const { run, transaction, journal, tasks } = yield* installed

        yield* run({ action: "disable", slug: "journal", revision: 1 })

        yield* transaction(requireCredential(journal.id, journal.credential)).pipe(
          expectFailure({ _tag: "Unauthorized" })
        )
        assert.deepStrictEqual((yield* transaction(listActive())).map((row) => row.id), [tasks.id])
      })))

    it.effect("accepts the credential again at a new revision once enabled", () =>
      inRuntime(Effect.gen(function*() {
        const { run, transaction, journal } = yield* installed

        yield* run({ action: "disable", slug: "journal", revision: 1 })
        yield* run({ action: "enable", slug: "journal", revision: 2 })

        assert.strictEqual((yield* transaction(requireCredential(journal.id, journal.credential))).revision, 3)
      })))
  })

  describe("moving to another origin", () => {
    const moved = Effect.gen(function*() {
      const context = yield* deployment
      const tasks = publisher("tasks")
      const before = yield* context.install(tasks("1.0.0"))
      const after = yield* context.install({ ...tasks("1.1.0"), origin: "https://todo.os.localhost" })

      return { ...context, before, after }
    })

    it.effect("keeps the app's id and refuses its previous credential", () =>
      inRuntime(Effect.gen(function*() {
        const { transaction, before, after } = yield* moved

        assert.strictEqual(after.id, before.id)
        yield* transaction(requireCredential(before.id, before.credential)).pipe(
          expectFailure({ _tag: "Unauthorized" })
        )
      })))

    it.effect("allows an operation the owner grants after the move", () =>
      inRuntime(Effect.gen(function*() {
        const { transaction, after } = yield* moved

        const edited = yield* transaction(
          change(after.id, { action: "grants", revision: 2, grants: ["entries.read", "entries.write"] })
        )

        assert.strictEqual(edited.origin, "https://todo.os.localhost")
        const decision = yield* transaction(decide(edited, { operation: "entries.write", resource: "entry" }, true))
        assert.strictEqual(decision.decision, "allow")
      })))
  })
})
