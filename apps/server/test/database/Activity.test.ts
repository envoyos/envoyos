/**
 * Home's activity timeline: what installed apps published, for the owner only, without the events Core raises.
 */
import { assert, layer } from "@effect/vitest"
import { SessionActor } from "@envoyos/api/Security"
import { publish } from "@envoyos/events/Outbox"
import type { Actor } from "@envoyos/identity/Contract"
import { GuestId } from "@envoyos/sdk/Identifiers"
import { expectFailure } from "@envoyos/testing/Failures"
import { Effect } from "effect"
import { randomUUID } from "node:crypto"

import { publishInstalled } from "../../src/modules/events/Publish.ts"
import { activityPage } from "../../src/modules/system/Activity.ts"
import { seedInstallation } from "../fixtures/Installation.ts"
import { Postgres } from "../setup/Postgres.ts"

const inRuntime = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.flatMap(Postgres, ({ runtime }) => Effect.provide(effect, runtime))

const as = (actor: Actor) => Effect.provideService(SessionActor, { ...actor, csrf: "test" })

// Notes publishes `note.created`. Core also records a settings change of the same app, which is not app activity.
const notes = Effect.gen(function*() {
  const seeded = yield* seedInstallation({
    slug: "notes",
    name: "Notes",
    grants: ["events.publish"],
    manifest: {
      id: "notes",
      capabilities: { required: ["events.publish"], optional: [] },
      resources: [{ name: "note", label: "Note" }],
      events: [{ name: "note.created", version: 1, resource: "note", fields: [] }]
    }
  })
  const { db, installation, owner } = seeded
  const principal = { owner: owner.id, apps: [], fresh: true, trace: randomUUID() }

  yield* publishInstalled(principal, installation, "note.created", {
    key: randomUUID(),
    name: "note.created",
    id: "n1",
    version: 1,
    revision: 1,
    fields: {}
  })
  yield* db.transaction((tx) => publish(tx, { app: installation.id, name: "settings.updated", id: "timezone" }))

  return seeded
})

layer(Postgres.layer, { timeout: "90 seconds" })("Home activity", (it) => {
  it.effect("lists what an app published and leaves out what Core raised for it", () =>
    inRuntime(Effect.gen(function*() {
      const { installation, actor } = yield* notes

      const { items } = yield* activityPage().pipe(as(actor))
      const mine = items.filter((item) => item.app === installation.slug)

      assert.deepStrictEqual(mine.map(({ id: _id, occurred: _occurred, ...item }) => item), [{
        app: installation.slug,
        appName: "Notes",
        name: installation.slug + ".note.created",
        topic: "note.created",
        version: 1,
        reference: { app: installation.slug, kind: "note", id: "n1" }
      }])
    })))

  it.effect("refuses a guest", () =>
    inRuntime(Effect.gen(function*() {
      yield* notes

      yield* activityPage().pipe(
        as({ kind: "guest", id: GuestId.make(randomUUID()), fresh: true }),
        expectFailure({ _tag: "Forbidden" })
      )
    })))
})
