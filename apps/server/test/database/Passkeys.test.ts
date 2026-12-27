import { assert, layer } from "@effect/vitest"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { opaqueToken } from "@envoyos/crypto/Random"
import { Database, type Transaction } from "@envoyos/database/Database"
import { guests } from "@envoyos/identity/access/Schema"
import type { Actor } from "@envoyos/identity/Contract"
import { beginCeremony, finishCeremony, spendChallenge } from "@envoyos/identity/passkeys/index"
import { issueBootstrap } from "@envoyos/identity/passkeys/Owner"
import { applyPassword, passwordSlots, provePassword } from "@envoyos/identity/passkeys/Password"
import { credentials, owner } from "@envoyos/identity/passkeys/Schema"
import { initializeSetup, reopenSetup } from "@envoyos/identity/passkeys/Setup"
import { announceSetup } from "@envoyos/identity/passkeys/SetupLink"
import { events, families, sessions } from "@envoyos/identity/Schema"
import { appCookie, familyCookie, proof } from "@envoyos/identity/Sessions"
import { GuestId } from "@envoyos/sdk/Identifiers"
import { telemetry } from "@envoyos/telemetry/Telemetry"
import { expectFailure } from "@envoyos/testing/Failures"
import { and, eq } from "drizzle-orm"
import { Clock, ConfigProvider, Console, Effect, Fiber, Layer, Queue, Redacted, Schema, Semaphore } from "effect"
import { FetchHttpClient } from "effect/http"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { limits } from "../../src/platform/ratelimit/Schema.ts"
import { passkey } from "../fixtures/Assertions.ts"
import { enrollment } from "../fixtures/Attestations.ts"
import { recordingFetch } from "../fixtures/Fetch.ts"
import { asRequest } from "../fixtures/Request.ts"
import { Postgres } from "../setup/Postgres.ts"
import { identityEndpoints } from "./IdentityEndpoints.ts"

const challenge = Schema.decodeUnknownEffect(Schema.Struct({ result: Schema.Struct({ challenge: Schema.String }) }))
const issued = Schema.decodeUnknownEffect(Schema.Struct({ challenge: Schema.String }))
const origin = "https://os.localhost"
const consoleOrigin = "https://console.os.localhost"

// The runtime never deletes the owner row, so the migrator clears it before each case that starts a fresh setup.
const clearOwner = Effect.gen(function*() {
  const { backup } = yield* Postgres

  yield* Effect.gen(function*() {
    yield* (yield* Database).delete(owner)
  }).pipe(Effect.provide(Layer.fresh(backup)))
})

layer(Postgres.layer, { timeout: "90 seconds" })("Passkeys", (it) => {
  it.effect("requires private proof for owner setup when no mode is set", () => Effect.gen(function*() {
    const { runtime } = yield* Postgres

    yield* clearOwner
    yield* Effect.gen(function*() {
      const db = yield* Database
      yield* initializeSetup.pipe(Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({}))))
      const [setup] = yield* db.select().from(owner)
      assert.strictEqual(setup.setupMode, "protected")
      assert.strictEqual(setup.expiresAt, 0)
    }).pipe(Effect.provide(runtime))
  }))

  it.effect("accepts one owner under concurrent enrollment and invalidates bootstrap", () => Effect.gen(function*() {
    const { runtime } = yield* Postgres

    yield* clearOwner
    yield* Effect.gen(function*() {
      const db = yield* Database
      yield* initializeSetup
      const [initial] = yield* db.select().from(owner)
      assert.strictEqual(initial.setupMode, "browser")
      yield* db.update(owner).set({ expiresAt: 0 })
      yield* initializeSetup
      const [expired] = yield* db.select().from(owner)
      assert.strictEqual(expired.expiresAt, 0)
      const now = yield* Clock.currentTimeMillis
      const password = opaqueToken().slice(0, 8)
      const setup = { mode: "setup", username: "Casey", password, workspaceName: "Studio", displayName: "Casey" }
      const access = (input: unknown, actor?: Actor) =>
        provePassword(input).pipe(
          Effect.flatMap((proof) =>
            db.transaction((tx) =>
              applyPassword(proof).pipe(asRequest({ tx, now, origin, actor, traceId: "owner", apps: [] }))
            )
          )
        )
      const call = (tx: Transaction, actor?: Actor) => ({ tx, now, origin, actor, traceId: "passkeys", apps: [] })
      const begin = (input: unknown, actor?: Actor) =>
        db.transaction((tx) => beginCeremony(input).pipe(asRequest(call(tx, actor))))
      const finish = (input: unknown, actor?: Actor) =>
        db.transaction((tx) => spendChallenge(input).pipe(asRequest(call(tx, actor)))).pipe(
          Effect.flatMap((spent) => db.transaction((tx) => finishCeremony(spent).pipe(asRequest(call(tx, actor)))))
        )

      yield* access(setup).pipe(expectFailure({ _tag: "Unauthorized" }))
      yield* reopenSetup
      yield* access({ ...setup, password: password.slice(0, 7) }).pipe(
        expectFailure({ _tag: "Invalid", field: "password" })
      )
      yield* access({ ...setup, username: "bad name" }).pipe(expectFailure({ _tag: "Invalid" }))
      yield* begin({ mode: "bootstrap" }).pipe(expectFailure({ _tag: "Invalid" }))

      const stale = Redacted.value(yield* issueBootstrap())
      const secret = Redacted.value(yield* issueBootstrap())
      yield* access(setup).pipe(expectFailure({ _tag: "Unauthorized" }))
      yield* access({ ...setup, secret: stale }).pipe(expectFailure({ _tag: "Unauthorized" }))

      const claim = access({ ...setup, secret }).pipe(Effect.result)
      const outcomes = yield* Effect.all([claim, claim], { concurrency: 2 })
      assert.sameMembers(outcomes.map((result) => result._tag), ["Success", "Failure"])
      const winner = outcomes.find((outcome) => outcome._tag === "Success")
      assert(winner)
      const { login, result } = winner.success
      assert.lengthOf(result.codes!, 8)
      assert.lengthOf(yield* db.select().from(credentials), 0)
      yield* initializeSetup
      const [enrolled] = yield* db.select().from(owner)
      assert.strictEqual(enrolled.workspaceName, "Studio")
      assert.strictEqual(enrolled.username, "casey")
      assert.notInclude(enrolled.passwordHash!, password)
      assert.isNull(enrolled.bootstrap)
      yield* reopenSetup.pipe(expectFailure({ _tag: "Conflict" }))
      yield* issueBootstrap().pipe(expectFailure({ _tag: "Conflict" }))
      yield* access({ ...setup, secret }).pipe(expectFailure({ _tag: "Unauthorized" }))

      const signIn = { mode: "login", username: "casey", password }
      yield* access({ ...signIn, password: opaqueToken() }).pipe(expectFailure({ _tag: "Unauthorized" }))
      yield* access({ ...signIn, username: "someone" }).pipe(expectFailure({ _tag: "Unauthorized" }))
      assert.deepStrictEqual((yield* access(signIn)).login, login)

      const add = { mode: "add" }
      yield* begin(add).pipe(expectFailure({ _tag: "Unauthorized" }))
      const first = yield* begin(add, login).pipe(Effect.flatMap(challenge))
      // A response that fails verification spends the challenge, so it cannot be retried.
      const retried = yield* begin(add, login).pipe(Effect.flatMap(challenge))
      yield* finish(enrollment(0, retried.result.challenge, "https://elsewhere.test"), login).pipe(Effect.result)
      yield* finish(enrollment(0, retried.result.challenge, origin), login).pipe(
        expectFailure({ _tag: "Unauthorized" })
      )
      yield* finish(enrollment(0, first.result.challenge, origin), login)
      assert.lengthOf(yield* db.select().from(credentials), 1)

      const change = { ...signIn, mode: "change", password: opaqueToken() }
      yield* access(change, { ...login, fresh: false }).pipe(expectFailure({ _tag: "FreshSignInRequired" }))
      yield* access(change, { ...login, kind: "guest", id: GuestId.make(login.id) }).pipe(
        expectFailure({ _tag: "Forbidden" })
      )

      // A password checked before a change committed cannot sign in after it.
      const outdated = yield* provePassword(signIn)
      yield* access(change, login)
      yield* db.transaction((tx) => applyPassword(outdated).pipe(asRequest(call(tx)))).pipe(
        expectFailure({ _tag: "Conflict" })
      )
      yield* access(signIn).pipe(expectFailure({ _tag: "Unauthorized" }))
      yield* access({ ...change, mode: "login" })
      assert.lengthOf(yield* db.select().from(credentials), 1)

      const recover = { ...signIn, mode: "recover", secret: result.codes![0] }
      const recovered = yield* access(recover)
      assert.notDeepEqual(recovered.result.codes, result.codes)
      yield* access(recover).pipe(expectFailure({ _tag: "Unauthorized" }))
      assert.lengthOf(yield* db.select().from(credentials), 0)
      assert.deepStrictEqual((yield* access(signIn)).login, login)
      const [reset] = yield* db.select().from(owner)
      assert.notStrictEqual(enrolled.passwordHash, reset.passwordHash)
    }).pipe(
      Effect.provide([ConfigProvider.layer(ConfigProvider.fromUnknown({ OWNER_SETUP_MODE: "browser" })), runtime])
    )
  }))

  it.effect("prints a setup link until an owner exists and never exports it", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const printed = yield* Queue.unbounded<string>()
      const collector = recordingFetch(() => Response.json({}))
      const now = yield* TestClock.withLive(Clock.currentTimeMillis)

      yield* TestClock.setTime(now)
      yield* clearOwner

      // Database calls run in real time, so the clock moves in small steps until the loop has acted.
      const advanceUntil = <A, E, R>(done: Effect.Effect<A, E, R>) =>
        TestClock.adjust("30 seconds").pipe(
          Effect.andThen(TestClock.withLive(Effect.sleep("3 millis"))),
          Effect.forever,
          Effect.raceFirst(done)
        )
      const link = Effect.map(Queue.take(printed), (text) => {
        const secret = /^ {2}https:\/\/home\.example\/auth\?setup#setup=([\w-]{43})$/m.exec(text)?.[1]
        assert(secret)
        return secret
      })

      const secrets = yield* Effect.gen(function*() {
        const db = yield* Database
        const proof = Effect.map(db.select().from(owner), ([row]) => row.bootstrap)

        const tick = TestClock.adjust("30 seconds").pipe(
          Effect.andThen(TestClock.withLive(Effect.sleep("50 millis")))
        )

        // An open browser window needs no link, and a proof issued from the terminal meanwhile keeps its full time.
        yield* initializeSetup
        yield* db.update(owner).set({ setupMode: "browser", expiresAt: now + 10 * 60_000 })
        const early = yield* Effect.forkChild(announceSetup("https://home.example"))
        yield* tick
        const typed = sha256Base64Url(Redacted.value(yield* issueBootstrap()))
        yield* tick
        yield* tick
        assert.strictEqual(yield* proof, typed)
        assert.strictEqual(yield* Queue.size(printed), 0)
        yield* Fiber.interrupt(early)

        // A new start prints a link of its own, because the log of the previous process may be gone.
        const loop = yield* Effect.forkChild(announceSetup("https://home.example"))

        const first = yield* link
        assert.strictEqual(yield* proof, sha256Base64Url(first))

        const second = yield* advanceUntil(link)
        assert.isAtLeast(yield* Clock.currentTimeMillis, now + 60 * 60_000)
        assert.strictEqual(yield* proof, sha256Base64Url(second))

        // A proof from the terminal keeps its full time.
        const issuedAt = yield* Clock.currentTimeMillis
        yield* issueBootstrap()
        const third = yield* advanceUntil(link)
        assert.isAtLeast(yield* Clock.currentTimeMillis, issuedAt + 15 * 60_000)

        yield* db.update(owner).set({ bootstrap: null })
        yield* advanceUntil(Fiber.join(loop))
        assert.strictEqual(yield* Queue.size(printed), 0)

        yield* Effect.logWarning("Setup link unavailable")

        return [first, second, third]
      }).pipe(
        Effect.provide([
          runtime,
          // The database layer has already read the telemetry settings of this process.
          Layer.fresh(telemetry({ revision: "test", role: "api" })).pipe(Layer.provide(ConfigProvider.layer(
            ConfigProvider.fromUnknown({
              TELEMETRY_PROVIDER: "axiom",
              TELEMETRY_ENDPOINT: "https://collector.example",
              TELEMETRY_LOG_LEVEL: "INFO",
              LOG_LEVEL: "OFF",
              TRACE_SAMPLE: "1"
            })
          )))
        ]),
        Effect.provideService(FetchHttpClient.Fetch, collector.fetch),
        Effect.provideService(Console.Console, {
          ...globalThis.console,
          log: (text: string) => void Queue.offerUnsafe(printed, text)
        })
      )

      const bodies = yield* Effect.promise(() => Promise.all(collector.requests.map((request) => request.text())))
      const exported = bodies.join("\n")

      assert.include(exported, "Setup link unavailable")
      for (const secret of secrets) assert.notInclude(exported, secret)
    }))
})

type Post = Effect.Success<ReturnType<typeof identityEndpoints>>

// Sets up a new owner over HTTP and returns the password.
const enrollOwner = Effect.fnUntraced(function*(post: Post) {
  yield* clearOwner
  const secret = Redacted.value(yield* issueBootstrap())
  const password = opaqueToken()
  const setup = { mode: "setup", username: "casey", password, workspaceName: "Studio", secret }

  assert.strictEqual((yield* post("password", setup)).status, 200)
  return password
})

// The hasher's 2 second slot wait runs on the server's clock, so this group uses live services.
layer(Postgres.layer, { timeout: "90 seconds", excludeTestServices: true })("Identity endpoints", (it) => {
  it.effect("signs in concurrent passwords and answers a saturated hasher without a denial", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const post = yield* identityEndpoints()

      yield* Effect.gen(function*() {
        const db = yield* Database
        const password = yield* enrollOwner(post)
        const denials = db.select().from(events).where(eq(events.decision, "deny"))
        const before = (yield* denials).length

        const logins = yield* Effect.all(
          Array.from({ length: 4 }, () => post("password", { mode: "login", username: "casey", password })),
          { concurrency: "unbounded" }
        )

        assert.deepStrictEqual(logins.map((response) => response.status), [200, 200, 200, 200])
        assert.lengthOf(yield* denials, before)

        yield* Semaphore.take(passwordSlots, 2)
        const saturated = yield* post("password", { mode: "login", username: "casey", password }).pipe(
          Effect.ensuring(Semaphore.release(passwordSlots, 2))
        )

        assert.strictEqual(saturated.status, 503)
        assert.strictEqual(saturated.headers["retry-after"], "1")
        assert.deepStrictEqual(yield* saturated.json, { _tag: "Unavailable" })
        assert.lengthOf(yield* denials, before)
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("refuses passkey ceremonies when the installation turns passkeys off", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const on = yield* identityEndpoints()
      const off = yield* identityEndpoints({ OS_PASSKEYS: "off" })

      yield* Effect.gen(function*() {
        yield* enrollOwner(on)

        assert.strictEqual((yield* on("begin", { mode: "login" })).status, 200)
        // A switched-off feature is refused, not a lost session, so Home never signs the browser out.
        assert.strictEqual((yield* off("begin", { mode: "login" })).status, 403)
        assert.strictEqual((yield* off("finish", { challenge: "unused", credential: {} })).status, 403)
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("rejects a malformed ceremony and an owner request without a session", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const post = yield* identityEndpoints()

      yield* Effect.gen(function*() {
        assert.strictEqual((yield* post("begin", { mode: "nope" })).status, 400)
        assert.strictEqual((yield* post("codes", {})).status, 401)
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("refuses a sign-in of the wrong account kind before issuing a session", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const post = yield* identityEndpoints()

      yield* Effect.gen(function*() {
        const db = yield* Database
        const password = yield* enrollOwner(post)
        const guest = GuestId.make(randomUUID())
        const key = passkey(guest)
        yield* db.insert(guests).values({ id: guest })
        yield* db.insert(credentials).values(key.row)

        const signIn = Effect.fnUntraced(function*(expect: string) {
          const begun = yield* post("begin", { mode: "login", expect }).pipe(
            Effect.flatMap((response) => response.json)
          )
          const { challenge } = yield* issued(begun)

          return yield* post("finish", { ...key.assert(challenge, origin), expect })
        })

        const wrong = yield* signIn("owner")
        assert.strictEqual(wrong.status, 401)
        assert.isUndefined(wrong.headers["set-cookie"])
        assert.lengthOf(yield* db.select().from(families).where(eq(families.subject, guest)), 0)
        assert.lengthOf(
          yield* db.select().from(events).where(and(eq(events.target, guest), eq(events.decision, "deny"))),
          1
        )

        const right = yield* signIn("guest")
        assert.strictEqual(right.status, 200)
        assert.isDefined(right.headers["set-cookie"])

        const owner = { mode: "login", username: "casey", password }
        assert.strictEqual((yield* post("password", { ...owner, expect: "guest" })).status, 401)
        assert.strictEqual((yield* post("password", { ...owner, expect: "owner" })).status, 200)
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("confirms the signed-in owner in place, on Home and from Console, within the sign-in limit", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const post = yield* identityEndpoints()

      yield* Effect.gen(function*() {
        const db = yield* Database
        const password = yield* enrollOwner(post)
        const signedIn = yield* post("password", { mode: "login", username: "casey", password })
        const cookie = signedIn.headers["set-cookie"]?.split(";")[0] ?? ""
        const token = cookie.slice(familyCookie.length + 1)
        const session = eq(families.digest, sha256Base64Url(token))
        const age = db.update(families).set({ verified: 0 }).where(session)
        const codes = Effect.map(post("codes", {}, cookie), (response) => response.status)

        yield* age
        assert.strictEqual(yield* codes, 403)

        const wrong = yield* post("confirm", { password: opaqueToken() }, cookie)
        assert.strictEqual(wrong.status, 400)
        assert.deepStrictEqual(yield* wrong.json, { _tag: "Invalid", field: "password" })
        assert.strictEqual(yield* codes, 403)
        assert.strictEqual((yield* post("confirm", { password })).status, 401)

        assert.strictEqual((yield* post("confirm", { password }, cookie)).status, 200)
        assert.strictEqual(yield* codes, 200)

        // Console holds its own cookie on the API host, and asks for a passkey of the Home host as a related origin.
        const [family] = yield* db.select().from(families).where(session)
        const key = passkey(family.subject)
        const system = opaqueToken()
        const host = "api." + new URL(origin).host
        yield* db.insert(credentials).values(key.row)
        yield* db.insert(sessions).values({
          host,
          app: "system",
          digest: sha256Base64Url(system),
          family: family.id
        })
        const fromConsole = (path: string, body: object) =>
          post("/system/" + path, body, appCookie("system") + "=" + system, host, {
            origin: consoleOrigin,
            "x-csrf": proof(system, "system")
          })

        yield* age
        const begun = yield* fromConsole("confirm/begin", {}).pipe(Effect.flatMap((response) => response.json))
        const { challenge } = yield* issued(begun)
        const answer = key.assert(challenge, consoleOrigin, new URL(origin).hostname)
        assert.strictEqual((yield* fromConsole("confirm", answer)).status, 200)
        assert.strictEqual(yield* codes, 200)
        assert.strictEqual((yield* fromConsole("confirm", answer)).status, 400)

        yield* db.update(limits).set({ used: 30 }).where(eq(limits.bucket, "login:unknown"))
        const held = [yield* post("confirm", { password }, cookie), yield* fromConsole("confirm", { password })]
        yield* db.delete(limits)
        assert.deepStrictEqual(held.map((response) => response.status), [429, 429])
      }).pipe(Effect.provide(runtime))
    }))
})
