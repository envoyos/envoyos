/**
 * Events between installed apps: the `apps` subscriber submits one job in each app the owner subscribed, under an
 * `EventProof` a worker claim checks again, and `events.read` pages through the same granted events.
 */
import { assert, layer } from "@effect/vitest"
import { revoke, setMode } from "@envoyos/applications/Links"
import { appLinks, installations } from "@envoyos/applications/Schema"
import { Database } from "@envoyos/database/Database"
import { acknowledge, type Claim, reserve } from "@envoyos/events/Dispatch"
import { deliveries, outbox } from "@envoyos/events/Schema"
import { make } from "@envoyos/sdk/Jobs"
import { EventDelivery, EventPage } from "@envoyos/sdk/Operations"
import { expectFailure } from "@envoyos/testing/Failures"
import { submitIn } from "@envoyos/workflows/Installed"
import { retry } from "@envoyos/workflows/Runs"
import { policies, runs } from "@envoyos/workflows/Schema"
import { and, eq } from "drizzle-orm"
import { Effect, Schema } from "effect"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { call } from "../../src/modules/applications/Calls.ts"
import { installedEvents } from "../../src/modules/events/Catchup.ts"
import { publishInstalled } from "../../src/modules/events/Publish.ts"
import { deliverToApps } from "../../src/modules/events/Subscriptions.ts"
import { seedInstallation } from "../fixtures/Installation.ts"
import { installedWorker } from "../fixtures/InstalledWorker.ts"
import { callFrom, grant as linkApps, request, seedApp, target, withWorker } from "../fixtures/LinkedApps.ts"
import { asMigrator } from "../fixtures/Migrator.ts"
import { asRequest } from "../fixtures/Request.ts"
import { Postgres } from "../setup/Postgres.ts"

// The outbox stamps events with PostgreSQL time, so the test clock starts ahead of it.
const inRuntime = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  TestClock.setTime(Date.UTC(2100, 0, 1)).pipe(
    Effect.andThen(Postgres),
    Effect.flatMap(({ runtime }) => Effect.provide(effect, runtime))
  )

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

const subscriberGrants = ["jobs.run", "events.subscribe"]

// A Journal that publishes `entry.created`, and `count` apps of the same owner that subscribe to it, each with a
// worker.
const seedApps = Effect.fnUntraced(function*(count: number) {
  const journal = yield* seedInstallation({
    slug: "journal",
    name: "Journal",
    grants: ["events.publish"],
    features: ["postgres"],
    manifest: {
      id: "journal",
      capabilities: { required: ["events.publish"], optional: [] },
      events: [{ name: topic, version: 1, resource: "entry", fields: ["title"] }]
    }
  })
  const subscribers = yield* Effect.forEach(Array.from({ length: count }), () =>
    seedInstallation({
      slug: "planner",
      name: "Planner",
      grants: subscriberGrants,
      features: ["postgres"],
      owner: journal.owner,
      manifest: {
        id: "planner",
        profile: "background",
        jobs: [changed],
        uses: [{
          app: journal.installation.slug,
          purpose: "Plan around new entries",
          required: true,
          events: [{ topic, version: 1, job: changed.name }]
        }],
        capabilities: { required: subscriberGrants, optional: [] }
      }
    }).pipe(
      Effect.flatMap((app) =>
        Effect.map(installedWorker(app.installation, app.token), (worker) => ({ ...app, ...worker }))
      )
    ))

  return { journal, subscribers }
})

type Apps = Effect.Success<ReturnType<typeof seedApps>>
type Subscriber = Apps["subscribers"][number]

// Grants the subscriber the Journal's topic as an owner review would, at `grantedAt`.
const grant = Effect.fnUntraced(function*(apps: Apps, subscriber: Subscriber, grantedAt = 0) {
  const [row] = yield* subscriber.db.insert(appLinks).values({
    caller: subscriber.installation.id,
    provider: apps.journal.installation.slug,
    publisher: apps.journal.installation.publisher,
    kind: "events",
    name: topic,
    version: 1,
    state: "granted",
    grantedAt
  }).returning()
  if (!row) return yield* Effect.die("The link was not stored")

  return row
})

const publish = (apps: Apps, title = "Agenda", record: { id: string; revision: number } = {
  id: randomUUID(),
  revision: 1
}) =>
  publishInstalled(
    { owner: apps.journal.actor.id, apps: [apps.journal.installation.id], trace: randomUUID(), fresh: false },
    apps.journal.installation,
    topic,
    { key: randomUUID(), ...record, version: 1, name: topic, fields: { title } }
  )

// Claims the `apps` delivery of `event`, after any retry backoff. Deliveries earlier cases left behind are
// acknowledged, so they never take the capacity this event needs.
const claimOf = Effect.fnUntraced(function*(event: string) {
  yield* TestClock.adjust("2 minutes")

  for (let pass = 0; pass < 20; pass++) {
    const claims = yield* reserve("apps")
    const claim = claims.find((item) => item.event.id === event)
    yield* Effect.forEach(claims.filter((item) => item !== claim), (item) => acknowledge(item, "completed"))
    if (claim) return claim
    if (!claims.length) break
  }

  return yield* Effect.die("The event has no due delivery")
})

const consume = (claim: Claim) => deliverToApps(claim, "apps:" + claim.event.id)

const runsOf = (app: Subscriber) => app.db.select().from(runs).where(eq(runs.app, app.installation.id))

const read = (apps: Apps, subscriber: Subscriber, page: { after?: string; limit?: number } = {}) =>
  subscriber.db.transaction((tx) =>
    installedEvents(subscriber.installation, "*", {
      topics: [{ app: apps.journal.installation.slug, topic, version: 1 }],
      ...page
    }).pipe(asRequest({ ...subscriber.request, tx }))
  ).pipe(Effect.flatMap(Schema.decodeUnknownEffect(EventPage)))

layer(Postgres.layer, { timeout: "90 seconds" })("Events between apps", (it) => {
  it.effect("submit exactly one job per event and subscriber across a retried delivery", () =>
    inRuntime(Effect.gen(function*() {
      const apps = yield* seedApps(1)
      const [planner] = apps.subscribers as [Subscriber]
      const link = yield* grant(apps, planner)
      const event = yield* publish(apps)

      const claim = yield* claimOf(event)
      assert.strictEqual(yield* consume(claim), "completed")
      // The acknowledgement is lost, so the delivery runs again.
      assert.strictEqual(yield* consume(claim), "completed")

      const delivered = yield* runsOf(planner)
      assert.lengthOf(delivered, 1)
      assert.deepStrictEqual(delivered[0]?.checkpoint, {
        _tag: "EventProof",
        link: link.id,
        linkRevision: link.revision,
        event,
        chain: []
      })
      assert.containsSubset(delivered[0]?.input, {
        event,
        app: apps.journal.installation.slug,
        topic,
        version: 1,
        resource: { kind: "entry", revision: 1 },
        fields: { title: "Agenda" }
      })
      assert.containsSubset(yield* planner.claim, { id: delivered[0]?.id })
    })))

  it.effect("routes a publication to the apps consumer, and a live widget's hint to Home without the record", () =>
    inRuntime(Effect.gen(function*() {
      const journal = yield* seedInstallation({
        slug: "journal",
        grants: ["events.publish"],
        manifest: {
          events: [{ name: topic, version: 1, resource: "entry", fields: ["title"] }],
          desktop: {
            widgets: [{ id: "today", name: "Today", path: "/today", kind: "live", provider: "today", layout: [] }]
          }
        }
      })
      const event = yield* publishInstalled(
        { owner: journal.actor.id, apps: [journal.installation.id], trace: randomUUID(), fresh: false },
        journal.installation,
        topic,
        { key: randomUUID(), id: "e1", revision: 4, version: 1, name: topic, fields: { title: "Agenda" } }
      )
      const routed = (id: string) =>
        journal.db.select({ subscriber: deliveries.subscriber }).from(deliveries).where(eq(deliveries.event, id))

      const [published] = yield* journal.db.select().from(outbox).where(eq(outbox.id, event))
      assert.containsSubset(published, { name: "journal-" + journal.installation.id.slice(0, 8) + "." + topic })
      assert.containsSubset(published, { resource: "entry", resourceId: "e1", revision: 4 })
      assert.deepStrictEqual(yield* routed(event), [{ subscriber: "apps" }])

      const [hint] = yield* journal.db.select().from(outbox).where(
        and(eq(outbox.app, "system"), eq(outbox.name, "widget.updated"), eq(outbox.resourceId, journal.installation.id))
      )
      assert.strictEqual(hint?.resource, "widget")
      assert.deepStrictEqual(yield* routed(hint!.id), [{ subscriber: "live" }])
    })))

  it.effect("neither deliver nor return an event published before the grant", () =>
    inRuntime(Effect.gen(function*() {
      const apps = yield* seedApps(2)
      const [early, late] = apps.subscribers as [Subscriber, Subscriber]
      yield* grant(apps, early)
      const event = yield* publish(apps)

      const [published] = yield* early.db.select().from(outbox).where(eq(outbox.id, event))
      if (!published) return yield* Effect.die("The event was not stored")
      yield* grant(apps, late, published.occurred + 1)

      assert.strictEqual(yield* consume(yield* claimOf(event)), "completed")

      assert.lengthOf(yield* runsOf(early), 1)
      assert.lengthOf(yield* runsOf(late), 0)
      assert.deepStrictEqual((yield* read(apps, early)).items.map((item) => item.event), [event])
      assert.deepStrictEqual(yield* read(apps, late), { items: [], next: null, more: false })
    })))

  it.effect("refuse a queued delivery at claim once the owner revokes the link", () =>
    inRuntime(Effect.gen(function*() {
      const apps = yield* seedApps(1)
      const [planner] = apps.subscribers as [Subscriber]
      const link = yield* grant(apps, planner)
      const event = yield* publish(apps)
      yield* consume(yield* claimOf(event))

      yield* planner.db.transaction((tx) =>
        revoke(planner.installation.id, link.id, link.revision).pipe(asRequest({ ...planner.request, tx }))
      )

      assert.isNull(yield* planner.claim)
      assert.containsSubset((yield* runsOf(planner))[0], { status: "failed", failure: "Denied" })
      yield* read(apps, planner).pipe(expectFailure({ _tag: "Forbidden" }))
    })))

  it.effect("stop deliveries while the owner pauses a subscription, but keep it readable", () =>
    inRuntime(Effect.gen(function*() {
      const apps = yield* seedApps(1)
      const [planner] = apps.subscribers as [Subscriber]
      const link = yield* grant(apps, planner)
      const queued = yield* publish(apps)
      yield* consume(yield* claimOf(queued))

      yield* planner.db.transaction((tx) =>
        setMode(planner.installation.id, link.id, "paused", link.revision).pipe(asRequest({ ...planner.request, tx }))
      )
      const later = yield* publish(apps)
      yield* consume(yield* claimOf(later))

      assert.isNull(yield* planner.claim)
      assert.deepStrictEqual((yield* runsOf(planner)).map((run) => run.status), ["failed"])
      assert.deepStrictEqual(
        (yield* read(apps, planner)).items.map((item) => item.event).sort(),
        [queued, later].sort()
      )
    })))

  it.effect("retry a failed delivery under the subscription's current revision", () =>
    inRuntime(Effect.gen(function*() {
      const apps = yield* seedApps(1)
      const [planner] = apps.subscribers as [Subscriber]
      const link = yield* grant(apps, planner)
      yield* consume(yield* claimOf(yield* publish(apps)))
      const [failed] = yield* runsOf(planner)
      if (!failed) return yield* Effect.die("The event was not delivered")
      yield* planner.db.update(runs).set({ status: "failed" }).where(eq(runs.id, failed.id))
      yield* planner.db.update(appLinks).set({ revision: link.revision + 1 }).where(eq(appLinks.id, link.id))

      const retried = yield* retry(failed.id, "console")

      assert.containsSubset(retried.checkpoint, { _tag: "EventProof", linkRevision: link.revision + 1 })
      assert.containsSubset(yield* planner.claim, { id: retried.id })
    })))

  it.effect("retry a delivery while a subscriber is at capacity, and deliver it once there is room", () =>
    inRuntime(Effect.gen(function*() {
      const apps = yield* seedApps(2)
      const [free, full] = apps.subscribers as [Subscriber, Subscriber]
      yield* grant(apps, free)
      yield* grant(apps, full)

      yield* full.db.insert(policies).values({
        app: full.installation.id,
        state: "active",
        concurrency: 3,
        capacity: 1,
        startMinute: 0,
        endMinute: 1440,
        timezone: "UTC",
        revision: 1
      })
      const filler = yield* full.db.transaction((tx) =>
        submitIn(tx, full.installation.id, full.actor.id, {
          job: changed.name,
          version: 1,
          key: "filler",
          input: {
            event: randomUUID(),
            app: apps.journal.installation.slug,
            topic,
            version: 1,
            resource: { kind: "entry", id: "filler", revision: 1 },
            fields: {},
            occurred: 0
          }
        })
      )
      const event = yield* publish(apps)

      const first = yield* claimOf(event)
      assert.strictEqual(yield* consume(first), "deferred")
      assert.isTrue(yield* acknowledge(first, "deferred"))
      assert.lengthOf(yield* runsOf(free), 1)
      assert.lengthOf(yield* runsOf(full), 1)

      yield* full.db.update(runs).set({ status: "completed" }).where(eq(runs.id, filler.id))

      assert.strictEqual(yield* consume(yield* claimOf(event)), "completed")
      assert.lengthOf(yield* runsOf(free), 1)
      assert.deepStrictEqual((yield* runsOf(full)).map((run) => run.key === filler.key), [true, false])
    })))

  it.effect("page through events.read without a gap across events that occurred at the same time", () =>
    inRuntime(Effect.gen(function*() {
      const apps = yield* seedApps(1)
      const [planner] = apps.subscribers as [Subscriber]
      yield* grant(apps, planner)

      const events = yield* Effect.forEach(["a", "b", "c", "d", "e"], (title) => publish(apps, title))
      // Events are append-only for the runtime, so the migrator gives them one time.
      yield* asMigrator(
        Effect.flatMap(
          Database,
          (db) => db.update(outbox).set({ occurred: 5000 }).where(eq(outbox.app, apps.journal.installation.id))
        )
      )

      const seen: Array<string> = []
      let after: string | undefined
      for (let page = 0; page < 5; page++) {
        const result = yield* read(apps, planner, { limit: 2, ...(after && { after }) })
        seen.push(...result.items.map((item) => item.event))
        after = result.next ?? undefined
        if (!result.more) break
      }

      assert.deepStrictEqual(seen, [...events].sort())
    })))
  // A grant committing alongside the publish is invisible to it, though the owner granted the link first.
  it.effect("deliver an event to a link whose grant committed after the publish", () =>
    inRuntime(Effect.gen(function*() {
      const apps = yield* seedApps(1)
      const [planner] = apps.subscribers as [Subscriber]
      const event = yield* publish(apps)
      yield* grant(apps, planner)

      assert.strictEqual(yield* consume(yield* claimOf(event)), "completed")
      assert.lengthOf(yield* runsOf(planner), 1)
    })))

  it.effect("defer a delivery while a subscriber's worker drains, and deliver it once the worker resumes", () =>
    inRuntime(Effect.gen(function*() {
      const apps = yield* seedApps(1)
      const [planner] = apps.subscribers as [Subscriber]
      yield* grant(apps, planner)
      const state = (value: "active" | "draining") =>
        planner.db.insert(policies).values({
          app: planner.installation.id,
          state: value,
          concurrency: 3,
          capacity: 10,
          startMinute: 0,
          endMinute: 1440,
          timezone: "UTC",
          revision: 1
        }).onConflictDoUpdate({ target: policies.app, set: { state: value } })

      yield* state("draining")
      const event = yield* publish(apps)

      // The busy app never uses up the delivery's retries, however long it drains.
      for (let attempt = 0; attempt < 12; attempt++) {
        const claim = yield* claimOf(event)
        assert.strictEqual(yield* consume(claim), "deferred")
        assert.isTrue(yield* acknowledge(claim, "deferred"))
      }
      const [delivery] = yield* planner.db.select().from(deliveries).where(eq(deliveries.event, event))
      assert.containsSubset(delivery, { state: "retry", failures: 0 })
      assert.lengthOf(yield* runsOf(planner), 0)

      yield* state("active")
      yield* TestClock.adjust("2 minutes")
      assert.strictEqual(yield* consume(yield* claimOf(event)), "completed")
      assert.lengthOf(yield* runsOf(planner), 1)
    })))

  it.effect("deliver again under the subscriber's new release when it updated between attempts", () =>
    inRuntime(Effect.gen(function*() {
      const apps = yield* seedApps(1)
      const [planner] = apps.subscribers as [Subscriber]
      yield* grant(apps, planner)
      const event = yield* publish(apps)

      assert.strictEqual(yield* consume(yield* claimOf(event)), "completed")
      const [stale] = yield* runsOf(planner)
      yield* planner.db.update(installations).set({ revision: planner.installation.revision + 1 }).where(
        eq(installations.id, planner.installation.id)
      )

      assert.strictEqual(yield* consume(yield* claimOf(event)), "completed")
      const delivered = yield* runsOf(planner)
      assert.sameMembers(delivered.map((run) => [run.id === stale!.id, run.status].join()), [
        "true,cancelled",
        "false,waiting_capacity"
      ])
      assert.strictEqual(
        delivered.find((run) => run.id !== stale!.id)?.installationRevision,
        planner.installation.revision + 1
      )
    })))
  it.effect("deliver the revision the provider published, never one Core counted", () =>
    inRuntime(Effect.gen(function*() {
      const apps = yield* seedApps(1)
      const [planner] = apps.subscribers as [Subscriber]
      yield* grant(apps, planner)
      const entry = randomUUID()

      // A late write of revision 6 arrives after revision 7 of the same entry.
      for (const revision of [7, 7, 6]) {
        const event = yield* publish(apps, "Agenda", { id: entry, revision })
        const claim = yield* claimOf(event)
        assert.strictEqual(yield* consume(claim), "completed")
        assert.isTrue(yield* acknowledge(claim, "completed"))
      }

      const delivered = yield* Effect.forEach(
        yield* runsOf(planner),
        (run) => Schema.decodeUnknownEffect(EventDelivery)(run.input)
      )
      assert.sameMembers(delivered.map((item) => item.resource.revision), [7, 7, 6])
    })))

  it.effect("carry a provider run's call chain to the subscriber of the event it publishes, which cannot call back", () =>
    inRuntime(Effect.gen(function*() {
      const lookup = make({
        name: "item.lookup",
        version: 1,
        timeout: 300000,
        attempts: 1,
        concurrency: 4,
        capabilities: ["events.publish"],
        input: Schema.Struct({ title: Schema.String }),
        output: Schema.Struct({ id: Schema.String })
      })
      const journal = yield* seedApp("journal", undefined, {
        grants: ["events.publish"],
        manifest: { jobs: [lookup], events: [{ name: topic, version: 1, resource: "entry", fields: ["title"] }] }
      }).pipe(Effect.flatMap(withWorker))
      const planner = yield* seedApp("planner", journal.owner, {
        grants: ["events.subscribe"],
        jobs: [{ ...changed, capabilities: ["apps.call"] }],
        manifest: {
          uses: [{
            app: journal.installation.slug,
            purpose: "Plan around new entries",
            required: true,
            events: [{ topic, version: 1, job: changed.name }]
          }]
        }
      }).pipe(Effect.flatMap(withWorker))
      yield* linkApps(planner, journal, "lookup")
      yield* planner.db.insert(appLinks).values({
        caller: planner.installation.id,
        provider: journal.installation.slug,
        publisher: journal.installation.publisher,
        kind: "events",
        name: topic,
        version: 1,
        state: "granted",
        grantedAt: 0
      })

      // Planner calls Journal, and Journal's provider run publishes the event.
      yield* call(planner.installation, planner.actor.id, target(journal, "lookup"), request())
      const { id, generation } = (yield* journal.claim) as { id: string; generation: number }
      const response = yield* journal.post({
        _tag: "Service",
        capability: "events.publish",
        resource: topic,
        payload: { key: randomUUID(), id: randomUUID(), revision: 1, version: 1, name: topic, fields: { title: "A" } },
        id,
        generation
      })
      const event = (yield* Effect.promise(() => response.json())) as string

      assert.strictEqual(yield* consume(yield* claimOf(event)), "completed")
      const [delivered] = yield* runsOf(planner)
      assert.containsSubset(delivered?.checkpoint, {
        _tag: "EventProof",
        chain: [planner.installation.id, journal.installation.id]
      })

      assert.deepStrictEqual(yield* callFrom(planner, yield* planner.claim, target(journal, "lookup")), {
        value: { failure: "Denied" }
      })
    })))
})
