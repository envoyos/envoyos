import { assert, describe, layer } from "@effect/vitest"
import { Conflict, NotFound } from "@envoyos/tide-domain/Errors"
import type { AccountId, XUserId } from "@envoyos/tide-domain/Ids"
import * as Effect from "effect/Effect"
import { Accounts } from "../../../../src/modules/accounts/Accounts.ts"
import { AuditLog } from "../../../../src/modules/audit/AuditLog.ts"
import { accountInput } from "../../../fixtures/Accounts.ts"
import { ownerFixture, testClient } from "../../../fixtures/Users.ts"
import { TestFeatures } from "../../../utils/TestFeatures.ts"

const missing = "account_01m9d7bkw0e00800000000007z" as AccountId

layer(TestFeatures)("Accounts", (it) => {
  describe("create", () => {
    it.effect("an account with a role, main when none is given, not yet known to X or verified", () =>
      Effect.gen(function*() {
        const accounts = yield* Accounts
        const { user } = yield* ownerFixture

        const account = yield* accounts.create(user.id, accountInput("sample123"))

        assert.deepStrictEqual(
          {
            handle: account.handle,
            role: account.role,
            xUserId: account.xUserId,
            verifiedAt: account.verifiedAt,
            archivedAt: account.archivedAt
          },
          {
            handle: "sample123",
            role: "main",
            xUserId: null,
            verifiedAt: null,
            archivedAt: null
          }
        )
      }))

    it.effect("a handle the user has, in another case: Conflict, accountExists", () =>
      Effect.gen(function*() {
        const accounts = yield* Accounts
        const { user } = yield* ownerFixture
        yield* accounts.create(user.id, accountInput("sample123"))

        const error = yield* accounts.create(user.id, accountInput("Sample123")).pipe(Effect.flip)

        assert.deepStrictEqual(error, new Conflict({ reason: "accountExists" }))
      }))

    it.effect("the same handle for two users: both have it", () =>
      Effect.gen(function*() {
        const accounts = yield* Accounts
        const first = yield* ownerFixture
        const second = yield* ownerFixture
        yield* accounts.create(first.user.id, accountInput("sample123"))

        const account = yield* accounts.create(second.user.id, accountInput("sample123"))

        assert.strictEqual(account.userId, second.user.id)
      }))

    it.effect("past the limit of active accounts (10): Conflict, accountLimit", () =>
      Effect.gen(function*() {
        const accounts = yield* Accounts
        const { user } = yield* ownerFixture
        yield* Effect.forEach(
          Array.from({ length: 10 }, (_, index) => `account${index}`),
          (handle) => accounts.create(user.id, accountInput(handle))
        )

        const error = yield* accounts.create(user.id, accountInput("one_more")).pipe(Effect.flip)

        assert.deepStrictEqual(error, new Conflict({ reason: "accountLimit" }))
      }))

    it.effect("an archived account doesn't count towards the limit or block its handle", () =>
      Effect.gen(function*() {
        const accounts = yield* Accounts
        const { user } = yield* ownerFixture
        const archived = yield* accounts.create(user.id, accountInput("sample123"))
        yield* accounts.archive(user.id, archived.id)

        const again = yield* accounts.create(user.id, accountInput("sample123"))

        assert.notStrictEqual(again.id, archived.id)
      }))
  })

  describe("update", () => {
    it.effect("changes only what it is given", () =>
      Effect.gen(function*() {
        const accounts = yield* Accounts
        const { user } = yield* ownerFixture
        const account = yield* accounts.create(user.id, accountInput("sample123"))

        const updated = yield* accounts.update(user.id, account.id, { role: "project" })

        assert.deepStrictEqual(
          { handle: updated.handle, colour: updated.colour, role: updated.role },
          { handle: "sample123", colour: "#3b82f6", role: "project" }
        )
      }))

    it.effect("to a handle of another active account: Conflict, accountExists", () =>
      Effect.gen(function*() {
        const accounts = yield* Accounts
        const { user } = yield* ownerFixture
        yield* accounts.create(user.id, accountInput("sample123"))
        const other = yield* accounts.create(user.id, accountInput("namera_ai"))

        const error = yield* accounts.update(user.id, other.id, { handle: "SAMPLE123" }).pipe(Effect.flip)

        assert.deepStrictEqual(error, new Conflict({ reason: "accountExists" }))
      }))

    it.effect("another user's account: NotFound", () =>
      Effect.gen(function*() {
        const accounts = yield* Accounts
        const owner = yield* ownerFixture
        const other = yield* ownerFixture
        const account = yield* accounts.create(owner.user.id, accountInput("sample123"))

        const error = yield* accounts.update(other.user.id, account.id, { role: "company" }).pipe(Effect.flip)

        assert.deepStrictEqual(error, new NotFound({ resource: "account", id: account.id }))
      }))
  })

  describe("archive and restore", () => {
    it.effect("archived accounts are listed only when asked, and restored", () =>
      Effect.gen(function*() {
        const accounts = yield* Accounts
        const { user } = yield* ownerFixture
        const account = yield* accounts.create(user.id, accountInput("sample123"))
        yield* accounts.archive(user.id, account.id)
        const active = yield* accounts.list(user.id)
        const all = yield* accounts.list(user.id, { archived: true })

        const restored = yield* accounts.restore(user.id, account.id)

        assert.deepStrictEqual([active.length, all.length, restored.archivedAt], [0, 1, null])
      }))

    it.effect("archiving twice keeps the first time", () =>
      Effect.gen(function*() {
        const accounts = yield* Accounts
        const { user } = yield* ownerFixture
        const account = yield* accounts.create(user.id, accountInput("sample123"))
        const first = yield* accounts.archive(user.id, account.id)

        const second = yield* accounts.archive(user.id, account.id)

        assert.deepStrictEqual(second.archivedAt, first.archivedAt)
      }))

    it.effect("restoring over an active account with its handle: Conflict, accountExists", () =>
      Effect.gen(function*() {
        const accounts = yield* Accounts
        const { user } = yield* ownerFixture
        const archived = yield* accounts.create(user.id, accountInput("sample123"))
        yield* accounts.archive(user.id, archived.id)
        yield* accounts.create(user.id, accountInput("sample123"))

        const error = yield* accounts.restore(user.id, archived.id).pipe(Effect.flip)

        assert.deepStrictEqual(error, new Conflict({ reason: "accountExists" }))
      }))
  })

  describe("remove", () => {
    it.effect("the account is gone, logged", () =>
      Effect.gen(function*() {
        const accounts = yield* Accounts
        const { user } = yield* ownerFixture
        const account = yield* accounts.create(user.id, accountInput("sample123"))

        yield* accounts.remove(user.id, account.id, testClient)

        assert.deepStrictEqual(
          yield* accounts.get(user.id, account.id).pipe(Effect.flip),
          new NotFound({
            resource: "account",
            id: account.id
          })
        )
        assert.deepStrictEqual(
          (yield* (yield* AuditLog).list(user.id, { size: 1 })).items.map((event) => [event.kind, event.summary]),
          [["accountDeleted", "Deleted @sample123"]]
        )
      }))

    it.effect("an account nobody has: NotFound", () =>
      Effect.gen(function*() {
        const accounts = yield* Accounts
        const { user } = yield* ownerFixture

        assert.deepStrictEqual(
          yield* accounts.remove(user.id, missing, testClient).pipe(Effect.flip),
          new NotFound({ resource: "account", id: missing })
        )
      }))
  })

  describe("identify", () => {
    it.effect("learns X's id of the user's account with that handle, in any case", () =>
      Effect.gen(function*() {
        const accounts = yield* Accounts
        const { user } = yield* ownerFixture
        yield* accounts.create(user.id, accountInput("sample123"))

        const account = yield* accounts.identify(user.id, "Sample123", "1491820092677832706" as XUserId)

        assert.strictEqual(account?.xUserId, "1491820092677832706")
      }))

    it.effect("keeps an id already known", () =>
      Effect.gen(function*() {
        const accounts = yield* Accounts
        const { user } = yield* ownerFixture
        yield* accounts.create(user.id, accountInput("sample123"))
        yield* accounts.identify(user.id, "sample123", "1491820092677832706" as XUserId)

        const again = yield* accounts.identify(user.id, "sample123", "999" as XUserId)

        assert.strictEqual(again, undefined)
        assert.strictEqual((yield* accounts.list(user.id))[0]?.xUserId, "1491820092677832706")
      }))
  })

  describe("verify", () => {
    it.effect("marks the account verified once, with one log entry", () =>
      Effect.gen(function*() {
        const accounts = yield* Accounts
        const { user } = yield* ownerFixture
        yield* accounts.create(user.id, accountInput("sample123"))
        yield* accounts.identify(user.id, "sample123", "1491820092677832706" as XUserId)

        const first = yield* accounts.verify(user.id, "1491820092677832706" as XUserId, testClient)
        const second = yield* accounts.verify(user.id, "1491820092677832706" as XUserId, testClient)

        assert.isNotNull(first?.verifiedAt)
        assert.deepStrictEqual(second?.verifiedAt, first?.verifiedAt)
        assert.deepStrictEqual(
          (yield* (yield* AuditLog).list(user.id, { size: 10 })).items.filter((event) =>
            event.kind === "accountVerified"
          )
            .map((event) => event.summary),
          ["Verified @sample123"]
        )
      }))

    it.effect("nothing for an X account the user hasn't added", () =>
      Effect.gen(function*() {
        const accounts = yield* Accounts
        const { user } = yield* ownerFixture

        assert.strictEqual(yield* accounts.verify(user.id, "1491820092677832706" as XUserId, testClient), undefined)
      }))
  })
})
