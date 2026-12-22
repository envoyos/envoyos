/**
 * Platform services an app calls with its owner's token or its backend token: notifications, connection setup,
 * search and sharing.
 */
import { assert, describe, layer } from "@effect/vitest"
import { denySetup, requestSetup } from "@envoyos/integrations/Setup"
import { save } from "@envoyos/notifications/Preferences"
import type { Rule } from "@envoyos/protocol/Notifications"
import { OwnerId } from "@envoyos/sdk/Identifiers"
import { Receipt } from "@envoyos/sdk/Notifications"
import { expectFailure } from "@envoyos/testing/Failures"
import { Effect, Schema } from "effect"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { installedProviders } from "../../src/modules/workspace/InstalledSearch.ts"
import { journalSession } from "../fixtures/InstalledSession.ts"
import { Postgres } from "../setup/Postgres.ts"

const inRuntime = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.flatMap(Postgres, ({ runtime }) => Effect.provide(effect, runtime))

layer(Postgres.layer, { timeout: "90 seconds" })("Installed services", (it) => {
  it.effect("delivers a notification once per dedupe key", () =>
    inRuntime(Effect.gen(function*() {
      const { post, query } = yield* journalSession
      const inbox = {
        ...query,
        operation: "notifications.send",
        resource: "review",
        payload: {
          category: "review",
          title: "Review",
          summary: "Open Notes.",
          urgency: "normal",
          dedupe: "review1",
          group: "notes"
        }
      }

      const receipt = yield* post(inbox)

      if (receipt._tag !== "Data") return assert.fail("Expected a notification receipt")
      assert.isTrue(Schema.is(Receipt)(receipt.value))
      assert.deepEqual(yield* post(inbox), receipt)
    })))

  it.effect("reads the owner's delivery choice per category, with an app rule over the default and no addresses", () =>
    inRuntime(Effect.gen(function*() {
      const { post, query, db, actor, journal } = yield* journalSession
      const read = (resource: string) =>
        post({ ...query, operation: "notifications.preferences", resource, payload: null }).pipe(
          Effect.map((reply) => "value" in reply ? reply.value : reply)
        )
      const preference = (app: string, rule: Rule) =>
        db.transaction((tx) => save(tx, actor.id, { app, category: app === "*" ? "*" : "review", rule }))

      yield* preference("*", { channels: ["email"], timezone: "UTC", urgentBypass: false })

      assert.deepStrictEqual(yield* read("review"), [
        { category: "review", channels: ["email"], timezone: "UTC", urgentBypass: false }
      ])

      yield* preference(journal.installation.id, {
        channels: ["push", "telegram"],
        timezone: "Europe/Berlin",
        urgentBypass: true,
        dailyLimit: 5,
        quiet: { start: 1320, end: 420 }
      })

      assert.deepStrictEqual(yield* read("*"), [{
        category: "review",
        channels: ["push", "telegram"],
        timezone: "Europe/Berlin",
        urgentBypass: true,
        quiet: { start: 1320, end: 420 }
      }])
      assert.containsSubset(yield* read("billing"), { failure: "Denied" })
    })))

  it.effect("lists no connections and no agents before the owner adds any", () =>
    inRuntime(Effect.gen(function*() {
      const { post, query } = yield* journalSession

      assert.containsSubset(
        yield* post({ ...query, operation: "connections.list", resource: "bindings", payload: {} }),
        {
          value: []
        }
      )
      assert.containsSubset(
        yield* post({ ...query, operation: "agents.run", resource: "definitions", payload: { action: "list" } }),
        { value: [] }
      )
    })))

  it.effect("answers a revoke of an unknown share as missing", () =>
    inRuntime(Effect.gen(function*() {
      const { send, read } = yield* journalSession
      const revoke = { action: "revoke", id: randomUUID(), shareId: randomUUID() }

      const missing = yield* send({ ...read, _tag: "Data", operation: "sharing.documents", payload: revoke })

      assert.strictEqual(missing.status, 404)
      assert.containsSubset(yield* Effect.promise(() => missing.json()), { _tag: "Missing" })
    })))

  describe("backend calls", () => {
    it.effect("answer the installation revision for the app's own resource", () =>
      inRuntime(Effect.gen(function*() {
        const { post, send, background, authorize, token } = yield* journalSession
        const revision = { ...background, operation: "services.background", resource: "revision", payload: null }

        assert.containsSubset(yield* post(revision), { allowed: true, value: (yield* authorize(token)).revision })
        assert.strictEqual((yield* send({ ...revision, resource: "other" })).status, 403)
      })))

    it.effect("refuse a token for another backend or release", () =>
      inRuntime(Effect.gen(function*() {
        const { send, background } = yield* journalSession

        assert.strictEqual(
          (yield* send({ ...background, token: { ...background.token, backend: randomUUID() } })).status,
          401
        )
        assert.strictEqual(
          (yield* send({ ...background, token: { ...background.token, release: "1.1.0" } })).status,
          401
        )
      })))

    it.effect("refuse connection calls, which need the owner", () =>
      inRuntime(Effect.gen(function*() {
        const { send, background } = yield* journalSession

        const response = yield* send({
          ...background,
          operation: "connections.list",
          resource: "bindings",
          payload: {}
        })

        assert.strictEqual(response.status, 403)
      })))

    it.effect("deny a capability the release does not declare", () =>
      inRuntime(Effect.gen(function*() {
        const { post, background } = yield* journalSession

        assert.containsSubset(yield* post({ ...background, operation: "telegram.commands" }), {
          allowed: false,
          value: null
        })
      })))

    it.effect("refuse an optional capability the app was not granted", () =>
      inRuntime(Effect.gen(function*() {
        const { send, background, tasks } = yield* journalSession

        // Tasks declares services.background as Journal does, but the owner did not grant it.
        const ungranted = {
          ...background,
          application: tasks.installation.slug,
          origin: tasks.installation.origin,
          installation: tasks.installation.id
        }

        assert.strictEqual((yield* send(ungranted, tasks.token)).status, 403)
      })))
  })

  describe("connection setup", () => {
    const pending = Effect.gen(function*() {
      const context = yield* journalSession
      const request = yield* TestClock.withLive(
        requestSetup(context.principal, context.journal.installation.id, { setup: "inbox" })
      )

      return { ...context, request }
    })

    it.effect("shows the app a pending request with a link to the app's page", () =>
      inRuntime(Effect.gen(function*() {
        const { post, query, request, journal } = yield* pending

        assert.containsSubset(
          yield* post({ ...query, operation: "connections.list", resource: "bindings", payload: { setup: "inbox" } }),
          { value: { state: "pending", id: request.id } }
        )
        assert.include(request.url, "/applications/" + journal.installation.slug + "#setup=")
      })))

    it.effect("hides a request from another owner", () =>
      inRuntime(Effect.gen(function*() {
        const { principal, journal, request } = yield* pending

        yield* requestSetup(
          { ...principal, owner: OwnerId.make(randomUUID()) },
          journal.installation.id,
          { status: request.id }
        ).pipe(expectFailure({ _tag: "IntegrationError", reason: "Missing" }))
      })))

    it.effect("records one denial", () =>
      inRuntime(Effect.gen(function*() {
        const { principal, journal, request } = yield* pending

        yield* denySetup(principal, request.id)

        assert.strictEqual(
          (yield* requestSetup(principal, journal.installation.id, { status: request.id })).state,
          "denied"
        )
        yield* denySetup(principal, request.id).pipe(expectFailure({ _tag: "IntegrationError", reason: "Conflict" }))
      })))

    it.effect("refuses a request for another installation revision", () =>
      inRuntime(Effect.gen(function*() {
        const { principal, journal } = yield* journalSession

        yield* requestSetup(principal, journal.installation.id, { setup: "inbox" }, 2).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Denied" })
        )
      })))

    it.effect("expires a request after 15 minutes", () =>
      inRuntime(Effect.gen(function*() {
        const { principal, journal } = yield* journalSession
        const expiring = yield* requestSetup(principal, journal.installation.id, { setup: "inbox" })

        yield* TestClock.adjust("16 minutes")

        assert.strictEqual(
          (yield* requestSetup(principal, journal.installation.id, { status: expiring.id })).state,
          "expired"
        )
      })))
  })

  describe("search", () => {
    const indexed = Effect.gen(function*() {
      const context = yield* journalSession
      const projection = {
        kind: "entry",
        id: "private",
        revision: 2,
        title: "First",
        text: "private content",
        path: "/?entry=private",
        deleted: false
      }
      const index = { ...context.read, _tag: "Data", operation: "search.index", payload: projection }
      assert.containsSubset(yield* context.post(index), { allowed: true, value: true })
      const source = (yield* installedProviders).find((item) => item.app === context.journal.installation.id)!
      const viewer = { owner: context.actor.id, audience: "owner" as const, grantRevision: "1", environment: "private" }
      const guest = { ...viewer, audience: "guest" as const }
      const lookup = (who: typeof viewer | typeof guest) =>
        Effect.map(source.resolveMany(who, ["private"]), (found) => found.get("private"))

      return { ...context, projection, index, viewer, guest, lookup }
    })

    it.effect("shows an indexed entry's title and link to the owner but not its text", () =>
      inRuntime(Effect.gen(function*() {
        const { lookup, viewer, binding, projection } = yield* indexed

        assert.containsSubset(yield* lookup(viewer), {
          title: "First",
          text: "",
          link: binding.origin + projection.path
        })
      })))

    it.effect("hides an indexed entry from guests", () =>
      inRuntime(Effect.gen(function*() {
        const { lookup, guest } = yield* indexed

        assert.isUndefined(yield* lookup(guest))
      })))

    it.effect("refuses an entry whose path leaves the app", () =>
      inRuntime(Effect.gen(function*() {
        const { send, index, projection } = yield* indexed

        assert.strictEqual((yield* send({ ...index, payload: { ...projection, path: "//example.org" } })).status, 400)
      })))

    it.effect("keeps a deleted entry out of results when the same revision arrives again", () =>
      inRuntime(Effect.gen(function*() {
        const { post, index, projection, lookup, viewer } = yield* indexed

        yield* post({ ...index, payload: { ...projection, deleted: true } })
        yield* post(index)

        assert.isUndefined(yield* lookup(viewer))
      })))
  })
})
