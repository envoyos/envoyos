/**
 * The cross-app security invariants D2.1 to D2.7 on one caller, Planner, and one provider, Notes, of the same owner. Each
 * case names the invariant it proves. Planner declares every kind of use of Notes, so a case grants only the links it
 * needs and every refusal comes from the guard under test.
 */
import { NodeServices } from "@effect/platform-node"
import { assert, describe, layer } from "@effect/vitest"
import * as Operations from "@envoyos/agents/Operations"
import { execute } from "@envoyos/applications/Deployment"
import { confirm, current, forCaller, revoke, setMode } from "@envoyos/applications/Links"
import { active, type Installation } from "@envoyos/applications/Registry"
import { appLinks, installations } from "@envoyos/applications/Schema"
import { ReadCache } from "@envoyos/cache/ReadCache"
import { sha256Hex } from "@envoyos/crypto/Digest"
import { blockedCapabilities } from "@envoyos/database/schema/Workloads"
import { reserve } from "@envoyos/events/Dispatch"
import type { Actor } from "@envoyos/identity/Contract"
import { GuestId } from "@envoyos/sdk/Identifiers"
import { make } from "@envoyos/sdk/Jobs"
import { EventDelivery } from "@envoyos/sdk/Operations"
import { HandoffToken, StoredFile } from "@envoyos/sdk/Storage"
import { expectFailure } from "@envoyos/testing/Failures"
import { runs } from "@envoyos/workflows/Schema"
import { eq } from "drizzle-orm"
import { Clock, Effect, Layer, Schema } from "effect"
import { FetchHttpClient } from "effect/http"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { call } from "../../src/modules/applications/Calls.ts"
import { publishInstalled } from "../../src/modules/events/Publish.ts"
import { deliverToApps } from "../../src/modules/events/Subscriptions.ts"
import { installedReferences } from "../../src/modules/identity/References.ts"
import { installedSearch } from "../../src/modules/workspace/AppSearch.ts"
import { project } from "../../src/modules/workspace/InstalledSearch.ts"
import { deployment, signer } from "../fixtures/Deployment.ts"
import { signedIn } from "../fixtures/InstalledGuestSession.ts"
import { identified, inStorage } from "../fixtures/InstalledStorage.ts"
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
import { transactAs } from "../fixtures/Request.ts"
import { Postgres } from "../setup/Postgres.ts"

// The outbox stamps events with PostgreSQL time, so the test clock starts at the real time.
const inRuntime = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  TestClock.withLive(Clock.currentTimeMillis).pipe(Effect.flatMap(TestClock.setTime), Effect.andThen(inStorage(effect)))

const topic = "entry.created"

const changed = make({
  name: "entry.changed",
  version: 1,
  timeout: 300000,
  attempts: 1,
  concurrency: 4,
  input: EventDelivery,
  output: Schema.Struct({ planned: Schema.Boolean })
})

const storage = [
  "storage.objects.share",
  "storage.objects.read",
  "storage.objects.reserve",
  "storage.objects.write",
  "storage.objects.publish"
]

const guest: Actor = { kind: "guest", id: GuestId.make(randomUUID()), fresh: true }

// Notes provides `lookup` and `save`, publishes `entry.created`, indexes and resolves its entries and keeps files.
// Planner uses all of it. Mail is a third app of the owner. No link is granted yet.
const crossApp = Effect.gen(function*() {
  const notes = yield* seedApp("notes", undefined, {
    grants: ["events.publish", "search.index", ...storage],
    manifest: {
      resources: [{ name: "entry", label: "Entry", resolve: true }],
      events: [{ name: topic, version: 1, resource: "entry", fields: ["title"] }]
    }
  }).pipe(Effect.flatMap(withWorker))
  const planner = yield* seedApp("planner", notes.owner, {
    grants: ["events.subscribe", "search.query", "references.resolve", "links.read", ...storage],
    jobs: [changed],
    manifest: {
      uses: [{
        app: notes.installation.slug,
        purpose: "Plan around entries",
        required: true,
        operations: [{ name: "lookup", version: 1 }, { name: "save", version: 1 }],
        events: [{ topic, version: 1, job: changed.name }],
        search: ["entry"],
        references: true
      }]
    }
  }).pipe(Effect.flatMap(withWorker))
  const mail = yield* seedApp("mail", notes.owner, { grants: storage }).pipe(Effect.flatMap(withWorker))
  const { actor, db } = notes
  const owner = actor.id
  const asOwner = transactAs(actor)

  // A granted link of another kind than an operation, as an owner review would write it.
  const link = Effect.fnUntraced(function*(kind: "events" | "search" | "references" | "files", caller: App = planner) {
    const name = kind === "events" ? topic : kind === "search" ? "entry" : "*"
    const [row] = yield* db.insert(appLinks).values({
      caller: caller.installation.id,
      provider: notes.installation.slug,
      publisher: notes.installation.publisher,
      kind,
      name,
      version: kind === "events" ? 1 : 0,
      state: "granted",
      grantedAt: 0
    }).returning()
    if (!row) return yield* Effect.die("The link was not stored")

    return row
  })
  const revoked = (row: typeof appLinks.$inferSelect) => asOwner(revoke(row.caller, row.id, row.revision))
  const block = (app: App) => db.insert(blockedCapabilities).values({ app: app.installation.id, capability: "apps" })

  const lookup = (payload: Schema.Json = request(), from: Installation = planner.installation) =>
    call(from, owner, target(notes, "lookup"), payload)

  const search = () =>
    asOwner(
      installedSearch(planner.installation, "*", {
        query: "bank",
        kinds: [{ app: notes.installation.slug, kind: "entry" }]
      })
    ).pipe(
      Effect.flatten,
      Effect.map(({ items }) => items.map(({ reference }) => reference.id)),
      Effect.provide(ReadCache.layer.pipe(Layer.provide(NodeServices.layer)))
    )
  yield* asOwner(project(notes.installation, "entry", {
    kind: "entry",
    id: "a1",
    revision: 1,
    title: "Call the bank",
    text: "",
    path: "/a1",
    deleted: false
  }))

  // Every request that reaches Notes' resolve route. Notes never answers, so a request that reaches it shows up here.
  const asked: Array<string> = []
  const resolve = () =>
    asOwner(
      installedReferences(planner.installation, {
        references: [{ app: notes.installation.slug, kind: "entry", id: "a1" }]
      })
    ).pipe(
      Effect.flatten,
      Effect.map(({ items }) => items.map((item) => item.state)),
      Effect.provide([ReadCache.layer.pipe(Layer.provide(NodeServices.layer)), FetchHttpClient.layer]),
      Effect.provideService(FetchHttpClient.Fetch, (url) => {
        asked.push(new Request(url).url)
        return Promise.resolve(new Response(null, { status: 503 }))
      })
    )

  // Publishes Notes' event and runs the `apps` delivery of it, if the event has one, answering Planner's deliveries.
  const publish = Effect.gen(function*() {
    const event = yield* publishInstalled(
      { owner, apps: [notes.installation.id], trace: randomUUID(), fresh: false },
      notes.installation,
      topic,
      { key: randomUUID(), id: randomUUID(), version: 1, revision: 1, name: topic, fields: { title: "Agenda" } }
    )
    yield* TestClock.adjust("2 minutes")
    const claim = (yield* reserve("apps")).find((item) => item.event.id === event)
    if (claim) yield* deliverToApps(claim, "apps:" + event)

    return (yield* runsOf(planner)).filter((row) => row.job === changed.name)
  })

  // Notes holds a published file `abc`.
  const body = Buffer.from("abc")
  const { id } = yield* notes.invoke("objects.reserve", {
    key: randomUUID(),
    name: "note.txt",
    mediaType: "text/plain",
    bytes: body.length,
    sha256: sha256Hex(body)
  }).pipe(Effect.flatMap(identified))
  yield* notes.invoke("objects.write", { id, body: body.toString("base64") })
  const file = (yield* notes.invoke("objects.publish", { id, consent: false }).pipe(Effect.flatMap(identified))).id
  const handoff = (to: App = planner) =>
    notes.invoke("objects.handoff", { id: file, to: to.installation.slug }).pipe(
      Effect.flatMap(Schema.decodeUnknownEffect(HandoffToken))
    )
  const adopt = (token: string, by: App = planner) =>
    by.invoke("objects.adopt", { token }).pipe(Effect.flatMap(Schema.decodeUnknownEffect(StoredFile)))

  return {
    db,
    actor,
    owner,
    notes,
    planner,
    mail,
    asOwner,
    link,
    revoked,
    block,
    lookup,
    search,
    resolve,
    asked,
    publish,
    file,
    handoff,
    adopt
  }
})

const database = { minimum: 2, recommended: 3, listeners: 0, workflows: 0, requiresIssuer: true }

// Signed releases of Notes, which provides `lookup` to `audiences`, and of Planner, which uses it.
const notesRelease = (sign: ReturnType<typeof signer>, audiences: ReadonlyArray<string> = ["apps"]) =>
  sign({
    format: 1,
    id: "notes",
    profile: "background",
    name: "Notes",
    description: "Notes",
    version: "1.0.0",
    surfaces: ["web", "api", "worker"],
    jobs: [make({
      name: "item.lookup",
      version: 1,
      timeout: 60000,
      attempts: 1,
      concurrency: 1,
      input: Schema.Struct({ title: Schema.String }),
      output: Schema.Struct({ id: Schema.String })
    })],
    provides: [{
      name: "lookup",
      version: 1,
      job: "item.lookup",
      title: "Look up",
      description: "Look up an entry",
      risk: "read",
      audiences
    }],
    capabilities: { required: ["jobs.run"], optional: [] },
    database
  }, ["jobs.run"])

const plannerRelease = signer()({
  format: 1,
  id: "planner",
  profile: "data",
  name: "Planner",
  description: "Planner",
  version: "1.0.0",
  surfaces: ["web", "api"],
  uses: [{
    app: "notes",
    purpose: "Look up entries",
    required: true,
    operations: [{ name: "lookup", version: 1 }]
  }],
  capabilities: { required: ["apps.call"], optional: [] },
  database
}, ["apps.call"])

const statusOf = (app: App) => Effect.map(runsOf(app), (rows) => rows.map((row) => [row.status, row.failure]))

layer(Postgres.storage, { timeout: "120 seconds" })("Cross-app security", (it) => {
  describe("D2.1 only a freshly signed-in owner creates or widens a grant", () => {
    it.effect("refuses a guest, a stale session and an app, and grants for the fresh owner", () =>
      inRuntime(Effect.gen(function*() {
        const { db, actor, notes, planner, lookup } = yield* crossApp
        const stale = { ...actor, fresh: false }
        const [pending] = yield* db.insert(appLinks).values({
          caller: planner.installation.id,
          provider: notes.installation.slug,
          kind: "operation",
          name: "lookup",
          version: 1,
          state: "pending"
        }).returning()
        const asked = yield* grant(planner, notes, "save", "ask")
        if (!pending) return yield* Effect.die("The link was not stored")
        const confirmAs = (who: Actor | undefined) =>
          transactAs(who)(confirm(planner.installation.id, pending.id, pending.revision))
        const allowAs = (who: Actor | undefined) =>
          transactAs(who)(setMode(planner.installation.id, asked.id, "allow", asked.revision))
        const applyAs = (who: Actor | undefined) =>
          transactAs(who)(
            execute(
              "os.localhost",
              { action: "apply" },
              () => Effect.succeed(false),
              () => Effect.void,
              () => Effect.succeed(new Map())
            )
          )

        yield* confirmAs(guest).pipe(expectFailure({ _tag: "Forbidden" }))
        yield* confirmAs(undefined).pipe(expectFailure({ _tag: "Forbidden" }))
        yield* confirmAs(stale).pipe(expectFailure({ _tag: "FreshSignInRequired" }))
        yield* allowAs(guest).pipe(expectFailure({ _tag: "Forbidden" }))
        yield* allowAs(undefined).pipe(expectFailure({ _tag: "Forbidden" }))
        yield* allowAs(stale).pipe(expectFailure({ _tag: "FreshSignInRequired" }))
        yield* applyAs(guest).pipe(expectFailure({ _tag: "Forbidden" }))
        yield* applyAs(undefined).pipe(expectFailure({ _tag: "Forbidden" }))
        yield* applyAs(stale).pipe(expectFailure({ _tag: "FreshSignInRequired" }))
        yield* lookup().pipe(expectFailure({ _tag: "ServiceError", reason: "Denied" }))
        assert.deepStrictEqual(
          (yield* db.select().from(appLinks).where(eq(appLinks.caller, planner.installation.id))).map((
            row
          ) => [row.name, row.state, row.mode]).sort(),
          [["lookup", "pending", "allow"], ["save", "granted", "ask"]]
        )

        yield* confirmAs(actor)
        assert.strictEqual((yield* lookup()).status, "running")
      })))
  })

  describe("D2.2 the grant is checked at every entry", () => {
    it.effect("apps.call refuses a caller without the link or without the capability", () =>
      inRuntime(Effect.gen(function*() {
        const { notes, planner, lookup } = yield* crossApp

        yield* lookup().pipe(expectFailure({ _tag: "ServiceError", reason: "Denied" }))

        yield* grant(planner, notes, "lookup")
        const ungranted = {
          ...planner.installation,
          grants: planner.installation.grants.filter((item) => item !== "apps.call")
        }
        yield* lookup(request(), ungranted).pipe(expectFailure({ _tag: "ServiceError", reason: "Denied" }))
        assert.lengthOf(yield* runsOf(notes), 0)
      })))

    it.effect("search.query refuses a provider's kind without the search link", () =>
      inRuntime(Effect.gen(function*() {
        const { link, search } = yield* crossApp

        yield* search().pipe(expectFailure({ _tag: "Forbidden" }))

        yield* link("search")
        assert.deepStrictEqual(yield* search(), ["a1"])
      })))

    it.effect("references.resolve denies a provider's reference without the link and never asks the provider", () =>
      inRuntime(Effect.gen(function*() {
        const { link, resolve, asked } = yield* crossApp

        assert.deepStrictEqual(yield* resolve(), ["denied"])
        assert.lengthOf(asked, 0)

        yield* link("references")
        yield* resolve()
        assert.lengthOf(asked, 1)
      })))

    it.effect("the event fan-out delivers nothing without the events link", () =>
      inRuntime(Effect.gen(function*() {
        const { link, publish } = yield* crossApp

        assert.lengthOf(yield* publish, 0)

        yield* link("events")
        assert.lengthOf(yield* publish, 1)
      })))

    it.effect("a handoff and its adoption need a files link from the recipient", () =>
      inRuntime(Effect.gen(function*() {
        const { notes, planner, link, handoff, adopt, revoked } = yield* crossApp

        yield* handoff().pipe(expectFailure({ _tag: "Forbidden" }))

        yield* grant(planner, notes, "lookup")
        yield* handoff().pipe(expectFailure({ _tag: "Forbidden" }))

        const row = yield* link("files")
        const { token } = yield* handoff()
        yield* revoked(row)
        yield* adopt(token).pipe(expectFailure({ _tag: "Forbidden" }))
      })))

    it.effect("a lease step and the output release check the grant again", () =>
      inRuntime(Effect.gen(function*() {
        const { db, notes, planner, lookup } = yield* crossApp
        yield* grant(planner, notes, "lookup")
        const { run } = yield* lookup()

        // The owner takes `apps.call` from Planner after the call entered, leaving the link in place.
        const grants = planner.installation.grants.filter((item) => item !== "apps.call")
        yield* db.update(installations).set({ grants }).where(eq(installations.id, planner.installation.id))

        assert.isNull(yield* notes.claim)
        assert.deepStrictEqual(yield* statusOf(notes), [["failed", "Denied"]])
        yield* lookup({ action: "inspect", run }).pipe(expectFailure({ _tag: "ServiceError", reason: "Denied" }))
      })))
  })

  describe("D2.3 a revocation stops the call at its next check", () => {
    it.effect("refuses a queued call at claim", () =>
      inRuntime(Effect.gen(function*() {
        const { notes, planner, lookup, revoked } = yield* crossApp
        const row = yield* grant(planner, notes, "lookup")
        yield* lookup()

        yield* revoked(row)

        assert.isNull(yield* notes.claim)
        assert.deepStrictEqual(yield* statusOf(notes), [["failed", "Denied"]])
      })))

    it.effect("denies a running provider job at its next renewal", () =>
      inRuntime(Effect.gen(function*() {
        const { notes, planner, lookup, revoked } = yield* crossApp
        const row = yield* grant(planner, notes, "lookup")
        const { run } = yield* lookup()
        assert.containsSubset(yield* notes.claim, { id: run })

        yield* revoked(row)

        yield* notes.poll({ _tag: "Renew", id: run, generation: 1 }).pipe(
          expectFailure({ _tag: "JobError", reason: "Denied" })
        )
      })))

    it.effect("never releases the output of a run that completed before the revocation", () =>
      inRuntime(Effect.gen(function*() {
        const { notes, planner, lookup, revoked } = yield* crossApp
        const row = yield* grant(planner, notes, "lookup")
        const { run } = yield* lookup()
        yield* notes.claim
        yield* notes.poll({ _tag: "Complete", id: run, generation: 1, output: { id: "secret" } })

        yield* revoked(row)

        yield* lookup({ action: "inspect", run }).pipe(expectFailure({ _tag: "ServiceError", reason: "Denied" }))
      })))

    it.effect("skips the link in the event fan-out", () =>
      inRuntime(Effect.gen(function*() {
        const { link, publish, revoked } = yield* crossApp
        const row = yield* link("events")
        assert.lengthOf(yield* publish, 1)

        yield* revoked(row)

        assert.lengthOf(yield* publish, 1)
      })))
  })

  describe("D2.4 inputs and outputs match the signed schema on both sides", () => {
    it.effect("refuses an input the operation does not accept, and an output it does not return", () =>
      inRuntime(Effect.gen(function*() {
        const { db, notes, planner, lookup } = yield* crossApp
        yield* grant(planner, notes, "lookup")

        yield* lookup({ ...request(), input: { title: 1 } }).pipe(
          expectFailure({ _tag: "ServiceError", reason: "Invalid" })
        )
        assert.lengthOf(yield* runsOf(notes), 0)

        const { run } = yield* lookup()
        yield* notes.claim
        const response = yield* notes.post({ _tag: "Complete", id: run, generation: 1, output: { id: 0 } })
        assert.strictEqual(response.status, 422)

        // An output that changed after the provider completed is checked again before Planner sees it.
        const second = yield* lookup()
        yield* notes.claim
        yield* notes.poll({ _tag: "Complete", id: second.run, generation: 1, output: { id: "a1" } })
        yield* db.update(runs).set({ output: { id: 0 } }).where(eq(runs.id, second.run))
        yield* lookup({ action: "inspect", run: second.run }).pipe(
          expectFailure({ _tag: "ServiceError", reason: "Invalid" })
        )
      })))
  })

  describe("D2.5 no credential crosses apps, and a file crosses only by a token bound to its recipient", () => {
    it.effect("gives the provider the caller's name but no credential, and refuses the caller's token", () =>
      inRuntime(Effect.gen(function*() {
        const { notes, planner, lookup } = yield* crossApp
        yield* grant(planner, notes, "lookup")
        yield* lookup()

        const lease = JSON.stringify(yield* notes.claim)
        for (const secret of [planner.token, planner.installation.credential!]) assert.notInclude(lease, secret)
        assert.containsSubset(JSON.parse(lease), {
          caller: {
            installation: planner.installation.id,
            app: planner.installation.slug,
            operation: "lookup",
            version: 1
          }
        })

        yield* notes.poll({ _tag: "Claim" }, planner.token).pipe(expectFailure({ _tag: "Unauthorized" }))
      })))

    it.effect("hands a file only to the app its token names, as a copy the sender cannot read", () =>
      inRuntime(Effect.gen(function*() {
        const { notes, planner, mail, file, link, handoff, adopt } = yield* crossApp
        yield* link("files")
        yield* link("files", mail)

        yield* planner.invoke("objects.read", { id: file }).pipe(expectFailure({ _tag: "Missing" }))

        const { token } = yield* handoff()
        yield* adopt(token, mail).pipe(expectFailure({ _tag: "Forbidden" }))

        const copy = yield* adopt(token)
        assert.notStrictEqual(copy.id, file)
        yield* notes.invoke("objects.read", { id: copy.id }).pipe(expectFailure({ _tag: "Missing" }))
      })))
  })

  describe("D2.6 a call chain has at most three apps and no cycle", () => {
    it.effect("refuses a call back to an app already on the chain", () =>
      inRuntime(Effect.gen(function*() {
        const { notes, planner, lookup } = yield* crossApp
        yield* grant(planner, notes, "lookup")
        yield* grant(notes, planner, "lookup")

        yield* lookup()

        assert.deepStrictEqual(yield* callFrom(notes, yield* notes.claim, target(planner, "lookup")), {
          value: { failure: "Denied" }
        })
        assert.lengthOf(yield* runsOf(planner), 0)
      })))

    it.effect("refuses a fourth hop", () =>
      inRuntime(Effect.gen(function*() {
        const apps = yield* seedApps(5)
        for (const [index, app] of apps.slice(0, 4).entries()) yield* grant(app, apps[index + 1]!, "lookup")
        const [first, second, third, fourth, fifth] = apps as [App, App, App, App, App]

        yield* call(first.installation, first.actor.id, target(second, "lookup"), request())
        yield* callFrom(second, yield* second.claim, target(third, "lookup"))
        yield* callFrom(third, yield* third.claim, target(fourth, "lookup"))

        assert.deepStrictEqual(yield* callFrom(fourth, yield* fourth.claim, target(fifth, "lookup")), {
          value: { failure: "Denied" }
        })
        assert.lengthOf(yield* runsOf(fifth), 0)
      })))
  })

  describe("D2.7 the `apps` kill switch stops traffic in and out of one app", () => {
    it.effect("stops calls, references and events out of a blocked caller", () =>
      inRuntime(Effect.gen(function*() {
        const { notes, planner, link, lookup, resolve, publish, block } = yield* crossApp
        yield* grant(planner, notes, "lookup")
        yield* link("references")
        yield* link("events")
        yield* lookup()

        yield* block(planner)

        yield* lookup().pipe(expectFailure({ _tag: "ServiceError", reason: "Denied" }))
        assert.isNull(yield* notes.claim)
        assert.deepStrictEqual(yield* resolve(), ["denied"])
        assert.lengthOf(yield* publish, 0)
      })))

    it.effect("stops calls and handoffs into a blocked provider", () =>
      inRuntime(Effect.gen(function*() {
        const { notes, planner, lookup, link, handoff, block } = yield* crossApp
        yield* grant(planner, notes, "lookup")
        yield* link("files")
        yield* lookup()
        yield* handoff()

        yield* block(notes)

        yield* lookup().pipe(expectFailure({ _tag: "ServiceError", reason: "Denied" }))
        assert.isNull(yield* notes.claim)
        yield* handoff().pipe(expectFailure({ _tag: "Forbidden" }))
      })))
  })

  describe("the publisher pin", () => {
    it.effect("matches no grant for an impostor with the same id and another signing key", () =>
      inRuntime(Effect.gen(function*() {
        const { install, run, transaction, actor } = yield* deployment
        const original = yield* install(notesRelease(signer()))
        const caller = yield* install(plannerRelease)
        const lookup = Effect.flatMap(
          transaction(active(caller.id)),
          (row) => call(row, actor.id, "notes/lookup@1", request())
        )
        assert.strictEqual((yield* lookup).status, "running")

        yield* run({ action: "disable", slug: "notes", revision: 1 })
        yield* run({ action: "remove", slug: "notes", revision: 2 })
        yield* run({ action: "purge", slug: "notes", id: original.id, revision: 3 })
        yield* install(notesRelease(signer()))

        assert.deepStrictEqual((yield* transaction(forCaller(caller.id))).map((row) => row.status), ["unavailable"])
        assert.isUndefined(
          yield* transaction(current(caller.id, { provider: "notes", kind: "operation", name: "lookup", version: 1 }))
        )
        yield* lookup.pipe(expectFailure({ _tag: "ServiceError", reason: "Denied" }))
      })))
  })

  // Today a link needs the `apps` audience, so an operation offered only to agents stays pending and no agent can be
  // granted it. This records that behaviour for the audit.
  describe("an operation offered only to agents", () => {
    it.effect("never grants an operation the provider offers only to agents", () =>
      inRuntime(Effect.gen(function*() {
        const { install, transaction } = yield* deployment
        yield* install(notesRelease(signer(), ["agents"]))
        const caller = yield* install(plannerRelease)

        assert.deepStrictEqual((yield* transaction(forCaller(caller.id))).map((row) => row.status), ["pending"])
        assert.deepStrictEqual(yield* transaction(Operations.offered(caller.id)), [])
      })))
  })

  describe("through the installed session", () => {
    // Journal becomes the caller: the owner grants it `apps.call` and a link to Notes' `lookup`.
    const calling = Effect.gen(function*() {
      const context = yield* signedIn
      const { db, journal } = context
      const notes = yield* seedApp("notes", journal.owner).pipe(Effect.flatMap(withWorker))
      const { capabilities } = journal.installation.release.manifest
      const release = {
        ...journal.installation.release,
        manifest: {
          ...journal.installation.release.manifest,
          capabilities: { ...capabilities, optional: [...capabilities.optional, "apps.call"] }
        }
      }
      yield* db.update(installations).set({ release, grants: [...journal.installation.grants, "apps.call"] }).where(
        eq(installations.id, journal.installation.id)
      )
      const data = (token: string) => ({
        _tag: "Data",
        token,
        operation: "apps.call",
        resource: target(notes, "lookup"),
        payload: request()
      })

      return { ...context, notes, data }
    })

    it.effect("forwards the owner's call only once the owner grants the link", () =>
      inRuntime(Effect.gen(function*() {
        const { journal, notes, data, post, token } = yield* calling

        assert.containsSubset(yield* post(data(token)), { allowed: true, value: { failure: "Denied" } })
        assert.lengthOf(yield* runsOf(notes), 0)

        yield* grant(journal, notes, "lookup")
        assert.containsSubset(yield* post(data(token)), { allowed: true, value: { status: "running" } })
        assert.lengthOf(yield* runsOf(notes), 1)
      })))

    it.effect("refuses a guest's call, even with the link granted", () =>
      inRuntime(Effect.gen(function*() {
        const { journal, notes, data, send, guestToken } = yield* calling
        yield* grant(journal, notes, "lookup")

        const response = yield* send(data(guestToken))

        assert.strictEqual(response.status, 200)
        assert.containsSubset(yield* Effect.promise(() => response.json()), { allowed: false, value: null })
        assert.lengthOf(yield* runsOf(notes), 0)
      })))
  })
})
