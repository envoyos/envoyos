/**
 * Owner grants between installed apps: the review records the links a caller uses, a provider's review confirms the
 * pending ones, and the owner revokes or narrows them on the app page.
 */
import { assert, describe, layer } from "@effect/vitest"
import { confirm, current, forCaller, revoke, setMode } from "@envoyos/applications/Links"
import { history } from "@envoyos/applications/Schema"
import { blockedCapabilities } from "@envoyos/database/schema/Workloads"
import { CurrentActor } from "@envoyos/identity/Contract"
import { make } from "@envoyos/sdk/Jobs"
import { expectFailure } from "@envoyos/testing/Failures"
import { and, eq } from "drizzle-orm"
import { Effect, Schema } from "effect"

import { deployment, signer } from "../fixtures/Deployment.ts"
import { Postgres } from "../setup/Postgres.ts"

const inRuntime = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.flatMap(Postgres, ({ runtime }) => Effect.provide(effect, runtime))

const database = { minimum: 2, recommended: 3, listeners: 0, workflows: 0, requiresIssuer: true }

const create = (output: Schema.Top = Schema.Struct({ id: Schema.String })) =>
  make({
    name: "note.create",
    version: 1,
    timeout: 60000,
    attempts: 1,
    concurrency: 1,
    input: Schema.Struct({ title: Schema.String }),
    output
  })

const operation = (version: number) => ({
  name: "create",
  version,
  job: "note.create",
  title: "Create a note",
  description: "Create a note with a title",
  risk: "write",
  audiences: ["apps"]
})

// Notes provides `create` to other apps. `provides` and `output` vary the contract between releases.
const notes = (
  sign: ReturnType<typeof signer>,
  version: string,
  provides = [operation(1)],
  output?: Schema.Top
) =>
  sign({
    format: 1,
    id: "notes",
    profile: "background",
    name: "Notes",
    description: "Notes",
    version,
    surfaces: ["web", "api", "worker"],
    jobs: [create(output)],
    provides,
    capabilities: { required: ["jobs.run"], optional: [] },
    database
  }, ["jobs.run"])

// Planner needs Notes' `create` v1 and may search Calendar's events.
const plannerRelease = (sign: ReturnType<typeof signer>, version: string, grants = ["apps.call"]) =>
  sign({
    format: 1,
    id: "planner",
    profile: "data",
    name: "Planner",
    description: "Planner",
    version,
    surfaces: ["web", "api"],
    uses: [
      { app: "notes", purpose: "Save meeting notes", required: true, operations: [{ name: "create", version: 1 }] },
      { app: "calendar", purpose: "Find meetings", required: false, search: ["event"] }
    ],
    capabilities: { required: ["apps.call"], optional: ["search.query"] },
    database
  }, grants)

const planner = plannerRelease(signer(), "1.0.0")

const createLink = { provider: "notes", kind: "operation", name: "create", version: 1 } as const
const searchLink = { provider: "calendar", kind: "search", name: "event", version: 0 } as const

const reviewed = Schema.decodeUnknownEffect(Schema.Struct({
  hash: Schema.String,
  uses: Schema.Array(Schema.Struct({
    name: Schema.String,
    mode: Schema.String,
    selected: Schema.Boolean,
    publisher: Schema.optionalKey(Schema.String),
    previousPublisher: Schema.optionalKey(Schema.String)
  })),
  requests: Schema.Array(Schema.Struct({ id: Schema.String, confirmable: Schema.Boolean })),
  warnings: Schema.Array(Schema.String)
}))

const installed = Schema.decodeUnknownEffect(Schema.Struct({ id: Schema.String }))

layer(Postgres.layer, { timeout: "90 seconds" })("App links", (it) => {
  describe("review", () => {
    it.effect("refuses a link the caller does not declare, at plan and at apply", () =>
      inRuntime(Effect.gen(function*() {
        const { run, plan } = yield* deployment
        const undeclared = [{ ...createLink, name: "delete", mode: "allow" }]

        yield* run({ action: "plan", ...planner, links: undeclared }).pipe(expectFailure({ _tag: "Invalid" }))

        const approved = yield* plan(planner)
        yield* run({
          action: "apply",
          ...planner,
          ...approved,
          links: undeclared,
          credential: "c".repeat(32)
        }).pipe(expectFailure({ _tag: "Invalid" }))
      })))

    it.effect("refuses a link whose capability the plan does not grant", () =>
      inRuntime(Effect.gen(function*() {
        const { run } = yield* deployment
        const search = [{ provider: "calendar", kind: "search", name: "event", version: 0, mode: "allow" }]

        yield* run({ action: "plan", ...planner, links: search }).pipe(expectFailure({ _tag: "Invalid" }))
        yield* run({ action: "plan", ...planner, grants: ["apps.call", "search.query"], links: search })
      })))
  })

  describe("pending links", () => {
    it.effect("stay pending until the owner confirms them in the provider's review, which pins that publisher", () =>
      inRuntime(Effect.gen(function*() {
        const { install, run, transaction } = yield* deployment
        const caller = yield* install(planner)

        const [pending] = yield* transaction(forCaller(caller.id))
        assert.strictEqual(pending?.status, "pending")

        const first = signer()
        const provider = notes(first, "1.0.0")
        const { requests } = yield* run({ action: "plan", ...provider }).pipe(Effect.flatMap(reviewed))
        assert.deepStrictEqual(requests, [{ id: pending.id, confirmable: true }])

        yield* install(provider)
        assert.strictEqual((yield* transaction(forCaller(caller.id)))[0]?.status, "pending")
        assert.isUndefined(yield* transaction(current(caller.id, createLink)))

        yield* install({ ...notes(first, "1.1.0"), confirm: [pending.id] })

        const [granted] = yield* transaction(forCaller(caller.id))
        assert.strictEqual(granted?.status, "granted")
        assert.isDefined(yield* transaction(current(caller.id, createLink)))
      })))

    it.effect("never match a provider from another publisher", () =>
      inRuntime(Effect.gen(function*() {
        const { install, run, transaction } = yield* deployment
        const original = yield* install(notes(signer(), "1.0.0"))
        const caller = yield* install(planner)

        const [link] = yield* transaction(forCaller(caller.id))
        assert.strictEqual(link?.status, "granted")

        yield* run({ action: "disable", slug: "notes", revision: 1 })
        yield* run({ action: "remove", slug: "notes", revision: 2 })
        yield* run({ action: "purge", slug: "notes", id: original.id, revision: 3 })

        const impostor = notes(signer(), "1.0.0")
        const { requests } = yield* run({ action: "plan", ...impostor }).pipe(Effect.flatMap(reviewed))
        assert.deepStrictEqual(requests, [])
        yield* run({ action: "plan", ...impostor, confirm: [link.id] }).pipe(expectFailure({ _tag: "Invalid" }))

        yield* install(impostor)
        assert.strictEqual((yield* transaction(forCaller(caller.id)))[0]?.status, "unavailable")
        assert.isUndefined(yield* transaction(current(caller.id, createLink)))
      })))
  })

  describe("provider updates", () => {
    it.effect("refuse a changed contract for a linked operation version", () =>
      inRuntime(Effect.gen(function*() {
        const { install, run } = yield* deployment
        const sign = signer()
        yield* install(notes(sign, "1.0.0"))
        yield* install(planner)

        const changed = notes(sign, "2.0.0", [operation(1)], Schema.Struct({ id: Schema.Number }))
        yield* run({ action: "plan", ...changed }).pipe(
          expectFailure({ _tag: "Conflict", detail: "Publish a new version of `notes.create`." })
        )
      })))

    it.effect("warn when they stop providing a linked version", () =>
      inRuntime(Effect.gen(function*() {
        const { install, run } = yield* deployment
        const sign = signer()
        yield* install(notes(sign, "1.0.0"))
        yield* install(planner)

        const { warnings } = yield* run({ action: "plan", ...notes(sign, "2.0.0", [operation(2)]) }).pipe(
          Effect.flatMap(reviewed)
        )
        assert.deepStrictEqual(warnings, ["Planner's calls to create v1 will stop."])
      })))
  })

  describe("caller updates", () => {
    // Planner holds a granted `create` and a pending optional Calendar search, then is updated with no link choices.
    const linked = Effect.gen(function*() {
      const context = yield* deployment
      const sign = signer()
      const grants = ["apps.call", "search.query"]
      yield* context.install(notes(signer(), "1.0.0"))
      const caller = yield* context.install({
        ...plannerRelease(sign, "1.0.0", grants),
        links: [{ ...createLink, mode: "allow" }, { ...searchLink, mode: "allow" }]
      })
      const update = (version: string) => plannerRelease(sign, version, grants)
      const links = Effect.map(
        context.transaction(forCaller(caller.id)),
        (rows) => rows.map(({ name, mode, status }) => ({ name, mode, status }))
      )

      return { ...context, caller, update, links }
    })

    it.effect("keep the owner's ask mode and optional links", () =>
      inRuntime(Effect.gen(function*() {
        const { transaction, install, caller, update, links } = yield* linked
        const create = (yield* transaction(forCaller(caller.id))).find((row) => row.name === "create")
        if (!create) return yield* Effect.die("Planner holds no create link")
        yield* transaction(setMode(caller.id, create.id, "ask", create.revision))

        yield* install(update("1.0.1"))
        assert.deepStrictEqual(yield* links, [
          { name: "event", mode: "allow", status: "pending" },
          { name: "create", mode: "ask", status: "granted" }
        ])
      })))

    it.effect("keep a required link the owner revoked, and record no revoke for a dropped pending link", () =>
      inRuntime(Effect.gen(function*() {
        const { transaction, install, db, caller, update, links } = yield* linked
        const create = (yield* transaction(forCaller(caller.id))).find((row) => row.name === "create")
        if (!create) return yield* Effect.die("Planner holds no create link")
        yield* transaction(revoke(caller.id, create.id, create.revision))

        yield* install(update("1.0.1"))
        assert.deepStrictEqual((yield* links).find((row) => row.name === "create"), {
          name: "create",
          mode: "allow",
          status: "revoked"
        })

        yield* install({ ...update("1.0.2"), links: [] })
        const audit = yield* db.select({ reason: history.reason }).from(history).where(
          and(eq(history.installation, caller.id), eq(history.action, "link.revoke"))
        )
        assert.deepStrictEqual(audit, [{ reason: "notes operation create v1" }])
      })))

    it.effect("leave a grant pending for the owner when its provider now comes from another publisher", () =>
      inRuntime(Effect.gen(function*() {
        const { run, install, transaction, caller, update, links } = yield* linked
        const original = yield* run({ action: "doctor", slug: "notes" }).pipe(Effect.flatMap(installed))
        yield* run({ action: "disable", slug: "notes", revision: 1 })
        yield* run({ action: "remove", slug: "notes", revision: 2 })
        yield* run({ action: "purge", slug: "notes", id: original.id, revision: 3 })
        yield* install(notes(signer(), "1.0.0"))

        const { uses } = yield* run({ action: "plan", ...update("1.0.1") }).pipe(Effect.flatMap(reviewed))
        const create = uses.find((use) => use.name === "create")
        assert.isDefined(create?.publisher)
        assert.isDefined(create?.previousPublisher)
        assert.notStrictEqual(create?.publisher, create?.previousPublisher)

        yield* install(update("1.0.1"))
        assert.deepStrictEqual((yield* links).find((row) => row.name === "create"), {
          name: "create",
          mode: "allow",
          status: "pending"
        })
        assert.isUndefined(yield* transaction(current(caller.id, createLink)))
      })))
  })

  describe("owner changes", () => {
    const linked = Effect.gen(function*() {
      const context = yield* deployment
      yield* context.install(notes(signer(), "1.0.0"))
      const caller = yield* context.install(planner)
      const [link] = yield* context.transaction(forCaller(caller.id))
      if (!link) return yield* Effect.die("Planner holds no link")

      return { ...context, caller, link }
    })

    it.effect("revoke bumps the revision, writes the audit row and ends the grant", () =>
      inRuntime(Effect.gen(function*() {
        const { transaction, db, caller, link } = yield* linked

        const revoked = yield* transaction(revoke(caller.id, link.id, link.revision))
        assert.strictEqual(revoked.status, "revoked")
        assert.strictEqual(revoked.revision, link.revision + 1)
        assert.isUndefined(yield* transaction(current(caller.id, createLink)))

        const audit = yield* db.select({ reason: history.reason }).from(history).where(
          and(eq(history.installation, caller.id), eq(history.action, "link.revoke"))
        )
        assert.deepStrictEqual(audit, [{ reason: "notes operation create v1" }])

        yield* transaction(revoke(caller.id, link.id, link.revision)).pipe(expectFailure({ _tag: "Conflict" }))
      })))

    it.effect("show a link the apps kill switch refuses as blocked", () =>
      inRuntime(Effect.gen(function*() {
        const { db, transaction, run, caller } = yield* linked
        const provider = yield* run({ action: "doctor", slug: "notes" }).pipe(Effect.flatMap(installed))
        yield* db.insert(blockedCapabilities).values({ app: provider.id, capability: "apps" })

        assert.strictEqual((yield* transaction(forCaller(caller.id)))[0]?.status, "blocked")
      })))

    it.effect("end with the caller's uninstall and outlast the provider's", () =>
      inRuntime(Effect.gen(function*() {
        const { run, transaction, caller, link } = yield* linked

        yield* run({ action: "disable", slug: "notes", revision: 1 })
        yield* run({ action: "remove", slug: "notes", revision: 2 })
        assert.deepStrictEqual((yield* transaction(forCaller(caller.id))).map((row) => [row.id, row.status]), [[
          link.id,
          "unavailable"
        ]])

        yield* run({ action: "disable", slug: "planner", revision: 1 })
        yield* run({ action: "remove", slug: "planner", revision: 2 })
        assert.deepStrictEqual(yield* transaction(forCaller(caller.id)), [])
      })))

    it.effect("need an owner with a fresh sign-in to widen a grant, and only an owner to narrow one", () =>
      inRuntime(Effect.gen(function*() {
        const { transaction, actor, caller, link } = yield* linked
        const asStale = Effect.provideService(CurrentActor, { ...actor, fresh: false })
        const asAnonymous = Effect.provideService(CurrentActor, undefined)

        const asked = yield* transaction(asStale(setMode(caller.id, link.id, "ask", link.revision)))
        yield* transaction(asStale(setMode(caller.id, link.id, "allow", asked.revision))).pipe(
          expectFailure({ _tag: "FreshSignInRequired" })
        )
        yield* transaction(asAnonymous(setMode(caller.id, link.id, "ask", asked.revision))).pipe(
          expectFailure({ _tag: "Forbidden" })
        )

        const revoked = yield* transaction(asStale(revoke(caller.id, link.id, asked.revision)))
        yield* transaction(asStale(confirm(caller.id, link.id, revoked.revision))).pipe(
          expectFailure({ _tag: "FreshSignInRequired" })
        )
      })))
  })
})
