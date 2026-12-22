import { NodeServices } from "@effect/platform-node"
import * as PgClient from "@effect/sql-pg/PgClient"
import { assert, layer } from "@effect/vitest"
import { ReadCache } from "@envoyos/cache/ReadCache"
import { Database, type Transaction } from "@envoyos/database/Database"
import { blockedCapabilities } from "@envoyos/database/schema/Workloads"
import { outbox } from "@envoyos/events/Schema"
import { guests } from "@envoyos/identity/access/Schema"
import type { Actor } from "@envoyos/identity/Contract"
import { owner as ownerRows } from "@envoyos/identity/passkeys/Schema"
import { events, vault } from "@envoyos/identity/Schema"
import { OwnerId, PrincipalId } from "@envoyos/sdk/Identifiers"
import { flag, flags, publicSearchEnabled } from "@envoyos/settings/Flags"
import { overrides } from "@envoyos/settings/Schema"
import { read, readUncached } from "@envoyos/settings/Settings"
import { reset, write } from "@envoyos/settings/Writes"
import { eq } from "drizzle-orm"
import { ConfigProvider, Effect, Layer, Tracer } from "effect"
import { randomUUID } from "node:crypto"

import { launchDisplay } from "../../src/modules/system/Bootstrap.ts"
import { outsideTransaction } from "../fixtures/Isolation.ts"
import { asRequest } from "../fixtures/Request.ts"
import { Postgres } from "../setup/Postgres.ts"

const local = ReadCache.layer.pipe(
  Layer.provide([NodeServices.layer, ConfigProvider.layer(ConfigProvider.fromUnknown({}))])
)
const owner = () => ({ id: OwnerId.make(randomUUID()), kind: "owner", fresh: true }) satisfies Actor
const call = (tx: Transaction, actor: Actor) => ({
  tx,
  actor,
  apps: ["alpha", "beta"],
  now: 0,
  traceId: randomUUID(),
  origin: "https://api.os.localhost"
})

// Counts SQL statements the way the request waterfall's `db.query.count` does.
const statements = Effect.fnUntraced(function*<A, E, R>(effect: Effect.Effect<A, E, R>) {
  let count = 0
  const tracer = Tracer.make({
    span: (options) => {
      const span = Tracer.nativeTracer.span(options)
      const end = span.end.bind(span)

      span.end = (time, exit) => {
        end(time, exit)
        if (span.attributes.has("db.query.text") || span.attributes.has("effect.sql.method")) count++
      }
      return span
    }
  })

  const result = yield* Effect.withTracer(effect, tracer)
  return { result, count }
})

layer(Postgres.layer, { timeout: "90 seconds" })("Settings", (it) => {
  it.effect("shares versioned preferences across devices without crossing app or owner boundaries", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      yield* Effect.gen(function*() {
        const db = yield* Database
        const user = owner()
        const value = {
          version: 1,
          values: { "sidebar.order": ["events", "runs"], "display": { "layout": "Board" }, "theme": "dark" }
        }
        const get = (actor: Actor, app: string, key: string) =>
          db.transaction((tx) => read(app, "desktop", key).pipe(asRequest(call(tx, actor)))).pipe(Effect.flatten)
        const set = (version: number, revision: number) =>
          db.transaction((tx) =>
            write("alpha", "mobile", "ui.alpha", {
              scope: "application",
              value: { ...value, version },
              revision
            }).pipe(asRequest(call(tx, user)))
          )
        yield* set(1, 0)
        assert.deepStrictEqual((yield* get(user, "alpha", "ui.alpha")).value, value)
        assert.deepStrictEqual((yield* get(owner(), "alpha", "ui.alpha")).value, { version: 1, values: {} })
        assert.strictEqual((yield* Effect.flip(get(user, "beta", "ui.alpha")))._tag, "SettingsError")
        assert.strictEqual((yield* Effect.flip(set(2, 1)))._tag, "SettingsError")
        const stale = yield* Effect.flip(set(1, 0))
        assert.strictEqual(stale._tag === "SettingsError" && stale.reason, "Conflict")
        yield* db.transaction((tx) =>
          write("system", "desktop", "ui.console", { scope: "owner", revision: 0, value }).pipe(
            asRequest(call(tx, user))
          )
        )
        assert.deepStrictEqual((yield* get(user, "system", "ui.console")).value, value)
        assert.deepStrictEqual((yield* get(user, "system", "ui.home")).value, { version: 1, values: {} })
        const home = {
          version: 1,
          values: {
            "home.v2.layout": {
              items: [],
              parents: {},
              names: {},
              cells: { console: 7 },
              dock: ["console"],
              hidden: []
            },
            "home.widgets.personal": [{ id: "note:1", text: "My desktop" }],
            "home.background": "Far orbit"
          }
        }
        yield* db.transaction((tx) =>
          write("system", "mobile", "ui.home", { scope: "owner", revision: 0, value: home }).pipe(
            asRequest(call(tx, user))
          )
        )
        assert.deepStrictEqual((yield* get(user, "system", "ui.home")).value, home)
        assert.deepStrictEqual((yield* get(owner(), "system", "ui.home")).value, { version: 1, values: {} })

        const guest = { id: PrincipalId.make(randomUUID()), kind: "guest", fresh: false } as const
        yield* db.insert(guests).values({ id: guest.id })
        assert.deepStrictEqual((yield* get(guest, "system", "ui.home")).value, { version: 1, values: {} })
        const layout = { version: 1, values: { "home.guest.layout": "List" } }
        yield* db.transaction((tx) =>
          write("system", "mobile", "ui.home", { scope: "owner", revision: 0, value: layout }).pipe(
            asRequest(call(tx, guest))
          )
        )
        assert.deepStrictEqual((yield* get(guest, "system", "ui.home")).value, layout)
        assert.deepStrictEqual((yield* get(user, "system", "ui.home")).value, home)
        assert.strictEqual((yield* Effect.flip(get(guest, "system", "ui.console")))._tag, "Forbidden")
        yield* db.update(guests).set({ disabled: true }).where(eq(guests.id, guest.id))
        assert.strictEqual((yield* Effect.flip(get(guest, "system", "ui.home")))._tag, "Forbidden")
        assert.deepStrictEqual((yield* get(user, "system", "ui.console")).value, value)
      }).pipe(Effect.provide([runtime, local]))
    }))

  it.effect("returns the owner's clock choice to Console", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      yield* Effect.gen(function*() {
        const db = yield* Database
        const user = owner()
        const launch = (surface: "home" | "console") =>
          db.transaction((tx) => launchDisplay("desktop", surface).pipe(asRequest(call(tx, user))))

        assert.deepStrictEqual((yield* launch("console")).format, { hourCycle: "h23" })
        yield* db.transaction((tx) =>
          write("system", "mobile", "ui.home", {
            scope: "owner",
            revision: 0,
            value: { version: 1, values: { "time.hourCycle": "h12" } }
          }).pipe(asRequest(call(tx, user)))
        )
        assert.deepStrictEqual((yield* launch("console")).format, { hourCycle: "h12" })
        assert.deepStrictEqual((yield* launch("console")).display.values, {})
        assert.deepStrictEqual((yield* launch("home")).format, { hourCycle: "h12" })
      }).pipe(Effect.provide([runtime, local]))
    }))

  it.effect("resolves the narrowest timezone and retains revisions across resets and cache restarts", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      yield* Effect.gen(function*() {
        const db = yield* Database
        const actor = owner()
        const get = (app: string, device: string) =>
          db.transaction((tx) => read(app, device, "timezone").pipe(asRequest(call(tx, actor)))).pipe(Effect.flatten)
        const set = (app: string, scope: string, revision: number, value: string) =>
          db.transaction((tx) =>
            write(app, "phone", "timezone", { scope, value, revision }).pipe(asRequest(call(tx, actor)))
          )
        const clear = (app: string, scope: string, revision: number) =>
          db.transaction((tx) => reset(app, "phone", "timezone", { scope, revision }).pipe(asRequest(call(tx, actor))))

        assert.strictEqual((yield* get("alpha", "phone")).value, "UTC")
        yield* set("system", "owner", 0, "Asia/Kolkata")
        yield* set("alpha", "application", 1, "Europe/London")
        yield* set("alpha", "device", 2, "America/New_York")
        assert.strictEqual((yield* get("alpha", "phone")).value, "America/New_York")
        assert.strictEqual((yield* get("alpha", "laptop")).value, "Europe/London")
        assert.strictEqual((yield* get("beta", "phone")).value, "Asia/Kolkata")
        assert.strictEqual((yield* clear("alpha", "device", 3)).source, "application")
        assert.strictEqual((yield* clear("alpha", "application", 4)).source, "owner")
        assert.deepStrictEqual(yield* get("alpha", "phone").pipe(Effect.provide(local)), {
          key: "timezone",
          revision: 5,
          source: "owner",
          value: "Asia/Kolkata"
        })
        assert.strictEqual((yield* clear("system", "owner", 5)).source, "default")
        assert.strictEqual((yield* Effect.flip(set("system", "owner", 0, "Asia/Tokyo")))._tag, "SettingsError")
        assert.strictEqual((yield* get("alpha", "phone")).revision, 6)

        const hints = yield* db.select({ app: outbox.app, revision: outbox.revision, payload: outbox.payload })
          .from(outbox).where(eq(outbox.resourceId, "timezone")).orderBy(outbox.revision)
        assert.deepStrictEqual(
          hints,
          ["system", "alpha", "alpha", "alpha", "alpha", "system"].map((app, index) => ({
            app,
            revision: index + 1,
            payload: { id: "timezone" }
          }))
        )
      }).pipe(Effect.provide([runtime, local]))
    }))

  it.effect("accepts only one write per revision and checks access before evaluating warm flags", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      yield* Effect.gen(function*() {
        const db = yield* Database
        const actor = owner()
        const guest: Actor = { id: PrincipalId.make(randomUUID()), kind: "guest", fresh: false }
        const evaluate = (who: Actor) =>
          db.transaction((tx) => flag("alpha", "phone", "search.semantic").pipe(asRequest(call(tx, who)))).pipe(
            Effect.flatten
          )
        const set = (scope: string, value: unknown) =>
          db.transaction((tx) =>
            write("alpha", "phone", "search.semantic", { scope, value, revision: 0 }).pipe(asRequest(call(tx, actor)))
          )

        assert.isFalse(yield* evaluate(actor))
        assert.strictEqual((yield* Effect.flip(set("owner", true)))._tag, "Forbidden")
        assert.strictEqual((yield* Effect.flip(set("device", true)))._tag, "SettingsError")
        assert.strictEqual((yield* Effect.flip(set("application", "true")))._tag, "SettingsError")
        const attempts = yield* Effect.forEach([true, false], (value) =>
          set("application", value).pipe(
            Effect.catchTag("SettingsError", (error) => Effect.succeed(error.reason))
          ), { concurrency: 2 })
        assert.include(attempts, "Conflict")
        const winner = attempts.find((attempt) => typeof attempt !== "string")
        assert.isDefined(winner)
        assert.strictEqual(yield* evaluate(actor), winner.value)
        assert.strictEqual((yield* Effect.flip(evaluate(guest)))._tag, "Forbidden")
        assert.lengthOf(yield* db.select().from(events).where(eq(events.actor, actor.id)), 1)

        yield* db.update(overrides).set({ value: "false" }).where(eq(overrides.owner, actor.id))
        const failure = yield* Effect.flip(
          db.transaction((tx) => readUncached("alpha", "phone", "search.semantic").pipe(asRequest(call(tx, actor))))
        )
        assert.include(failure, { _tag: "SettingsError", reason: "Corrupt" })
      }).pipe(Effect.provide([runtime, local]))
    }))

  it.effect("looks up cached settings after the transaction commits and follows a newer revision", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      yield* Effect.gen(function*() {
        const db = yield* Database
        const client = yield* PgClient.PgClient
        const cache = yield* ReadCache
        const actor = owner()
        const guarded = ReadCache.of({
          ...cache,
          read: (input, schema, load) =>
            outsideTransaction(client, "cache.read").pipe(Effect.andThen(cache.read(input, schema, load)))
        })
        const set = (value: boolean, revision: number) =>
          db.transaction((tx) =>
            write("alpha", "phone", "search.semantic", { scope: "application", value, revision }).pipe(
              asRequest(call(tx, actor))
            )
          )

        yield* set(true, 0)
        const lookup = yield* db.transaction((tx) =>
          flag("alpha", "phone", "search.semantic").pipe(asRequest(call(tx, actor)))
        ).pipe(
          Effect.provideService(ReadCache, guarded)
        )
        yield* set(false, 1)

        // The lookup read revision 1. Its load sees revision 2 and retries under that key instead of caching it.
        assert.isFalse(yield* lookup)
      }).pipe(Effect.provide([runtime, local]))
    }))

  it.effect("reads search flags for many apps in two queries", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      yield* Effect.gen(function*() {
        const db = yield* Database
        const actor = owner()
        const apps = ["one", "two", "three", "four", "five", "six"]
        const scoped = (tx: Transaction) => ({ ...call(tx, actor), apps })
        const evaluate = statements(
          db.transaction((tx) =>
            flags(apps, "phone", ["search.enabled", "search.semantic"]).pipe(asRequest(scoped(tx)))
          ).pipe(
            Effect.flatten
          )
        )

        yield* db.insert(blockedCapabilities).values({ app: "two", capability: "search" })
        yield* db.transaction((tx) =>
          write("three", "phone", "search.semantic", { scope: "application", value: true, revision: 0 }).pipe(
            asRequest(scoped(tx))
          )
        )

        const cold = yield* evaluate
        const warm = yield* evaluate
        const enabled = new Set(["search.enabled"])

        assert.deepStrictEqual(
          cold.result,
          new Map([
            ["one", enabled],
            ["two", new Set()],
            ["three", new Set(["search.enabled", "search.semantic"])],
            ["four", enabled],
            ["five", enabled],
            ["six", enabled]
          ])
        )
        assert.deepStrictEqual(warm.result, cold.result)
        assert.isAtMost(cold.count, 3)
        assert.isAtMost(warm.count, 2)

        // The share host has no actor, so it reads the installation owner's policy, for enabled apps only.
        yield* db.insert(ownerRows).values({ id: actor.id })
        const published = statements(
          db.transaction((tx) =>
            publicSearchEnabled([...apps, "seven"]).pipe(asRequest({ ...call(tx, actor), actor: undefined, apps }))
          ).pipe(Effect.flatten)
        )
        const shared = yield* published

        assert.deepStrictEqual(shared.result, ["one", "three", "four", "five", "six"])
        assert.isAtMost(shared.count, 4)
        assert.isAtMost((yield* published).count, 3)
      }).pipe(Effect.provide([runtime, local]))
    }))

  it.effect("accepts only active app-specific credential references and never caches a suspended one", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      yield* Effect.gen(function*() {
        const db = yield* Database
        const actor = owner()
        const id = randomUUID()
        yield* db.insert(vault).values({
          id,
          owner: actor.id,
          service: "alpha",
          purpose: "integration",
          version: "1",
          ciphertext: randomUUID()
        })
        const set = (app: string, value: string) =>
          db.transaction((tx) =>
            write(app, "phone", "integration.credential", { scope: "application", revision: 0, value }).pipe(
              asRequest(call(tx, actor))
            )
          )
        const get = db.transaction((tx) =>
          read("alpha", "phone", "integration.credential").pipe(asRequest(call(tx, actor)))
        ).pipe(
          Effect.flatten
        )

        assert.strictEqual((yield* Effect.flip(set("alpha", "raw key")))._tag, "SettingsError")
        assert.strictEqual((yield* Effect.flip(set("beta", id)))._tag, "Missing")
        yield* set("alpha", id)
        assert.strictEqual((yield* get).value, id)
        yield* db.update(vault).set({ suspended: true }).where(eq(vault.id, id))
        assert.strictEqual((yield* Effect.flip(get))._tag, "Missing")
      }).pipe(Effect.provide([runtime, local]))
    }))
})
