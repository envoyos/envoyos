import { assert, describe, layer } from "@effect/vitest"
import { Conflict, NotEnoughSignals, NotFound } from "@envoyos/tide-domain/Errors"
import type { DeviceId } from "@envoyos/tide-domain/Ids"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as TestClock from "effect/testing/TestClock"
import { Accounts } from "../../../../src/modules/accounts/Accounts.ts"
import { Memory } from "../../../../src/modules/memory/Memory.ts"
import { Suggestions } from "../../../../src/modules/suggestions/Suggestions.ts"
import { accountInput } from "../../../fixtures/Accounts.ts"
import { ownerFixture } from "../../../fixtures/Users.ts"
import { TestFeatures } from "../../../utils/TestFeatures.ts"

const OWNER = { kind: "owner" } as const
const CYCLE = { kind: "cycle", deviceId: "device_01m9d3xr80f8dr5gymwqvafe69" as DeviceId } as const

layer(TestFeatures)("Memory", (it) => {
  describe("write", () => {
    it.effect("an owner fact: active, seen once, its making recorded", () =>
      Effect.gen(function*() {
        const memory = yield* Memory
        const { user } = yield* ownerFixture

        const made = yield* memory.write(user.id, OWNER, {
          scope: "you",
          kind: "fact",
          text: "I work at Namespace.",
          source: "owner"
        })
        const detail = yield* memory.get(user.id, made.id)

        assert.deepStrictEqual([made.status, made.seenCount, made.author, made.evidence], ["active", 1, OWNER, []])
        assert.deepStrictEqual(detail.events.map((event) => [event.data, event.by]), [[
          { kind: "created", status: "active" },
          OWNER
        ]])
      }))

    it.effect("the cycle's lesson seen once: proposed", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture

        const made = yield* (yield* Memory).write(user.id, CYCLE, {
          scope: "you",
          kind: "lesson",
          text: "Question hooks get replies.",
          source: "outcome"
        })

        assert.deepStrictEqual([made.status, made.decidedAt], ["proposed", null])
      }))

    it.effect("evidence naming another user's suggestion: NotFound evidence, nothing written", () =>
      Effect.gen(function*() {
        const memory = yield* Memory
        const owner = yield* ownerFixture
        const other = yield* ownerFixture
        const account = yield* (yield* Accounts).create(owner.user.id, accountInput("envoy1084"))
        const theirs = (yield* (yield* Suggestions).create(
          owner.user.id,
          { kind: "owner" },
          { account: account.id, kind: "post", draft: { kind: "post", text: "Theirs" } },
          { dryRun: false }
        )).suggestion

        const error = yield* memory.write(other.user.id, CYCLE, {
          scope: "you",
          kind: "preference",
          text: "Shorter posts.",
          source: "skip",
          evidence: [{ type: "suggestion", id: theirs.id }]
        }).pipe(Effect.flip)
        const listed = yield* memory.list(other.user.id, { statuses: ["active", "proposed", "retired"] })

        assert.deepStrictEqual(error, new NotFound({ resource: "evidence", id: theirs.id }))
        assert.deepStrictEqual(listed.items, [])
      }))
  })

  it.effect("a second active voice for an account: the first retired, replaced by the second", () =>
    Effect.gen(function*() {
      const memory = yield* Memory
      const { user } = yield* ownerFixture
      const account = yield* (yield* Accounts).create(user.id, accountInput("envoy1084"))
      const voice = { scope: "account", kind: "brief", field: "voice", account: account.id, source: "owner" } as const

      const first = yield* memory.write(user.id, OWNER, { ...voice, text: "Calm." })
      const second = yield* memory.write(user.id, OWNER, { ...voice, text: "Plain, technical." })
      const detail = yield* memory.get(user.id, first.id)

      assert.deepStrictEqual([detail.entry.status, second.status], ["retired", "active"])
      assert.deepStrictEqual(detail.events.at(-1)?.data, { kind: "retired", why: "replaced", supersededBy: second.id })
    }))

  it.effect("the cycle's lesson: refused at 2 signals, promoted at 3", () =>
    Effect.gen(function*() {
      const memory = yield* Memory
      const { user } = yield* ownerFixture
      const lesson = yield* memory.write(user.id, CYCLE, {
        scope: "you",
        kind: "lesson",
        text: "Threads do better on Sundays.",
        source: "outcome"
      })
      const signal = [{ type: "stat", id: "results:byWeekday:sunday" }] as const

      yield* memory.reinforce(user.id, CYCLE, lesson.id, signal)
      const refused = yield* memory.promote(user.id, CYCLE, lesson.id).pipe(Effect.flip)
      yield* memory.reinforce(user.id, CYCLE, lesson.id, signal)
      const promoted = yield* memory.promote(user.id, CYCLE, lesson.id)

      assert.deepStrictEqual(refused, new NotEnoughSignals({ id: lesson.id, seenCount: 2, needed: 3 }))
      assert.deepStrictEqual([promoted.status, promoted.seenCount, promoted.evidence.length], ["active", 3, 2])
    }))

  it.effect("the cycle retiring the owner's preference: a proposal, which the owner accepts by retiring it", () =>
    Effect.gen(function*() {
      const memory = yield* Memory
      const { user } = yield* ownerFixture
      const preference = yield* memory.write(user.id, OWNER, {
        scope: "you",
        kind: "preference",
        text: "Never post on weekends.",
        source: "owner"
      })

      const proposed = yield* memory.retire(user.id, CYCLE, preference.id, "Weekend posts did best last month")
      const retired = yield* memory.retire(user.id, OWNER, preference.id, undefined)
      const again = yield* memory.retire(user.id, OWNER, preference.id, undefined).pipe(Effect.flip)

      assert.deepStrictEqual(
        [proposed.status, proposed.retireProposal?.why, proposed.retireProposal?.by],
        ["active", "Weekend posts did best last month", CYCLE]
      )
      assert.deepStrictEqual([retired.status, retired.retireProposal], ["retired", null])
      assert.deepStrictEqual(again, new Conflict({ reason: "statusNotAllowed" }))
    }))

  it.effect("expire: a fact past its time and a proposal untouched for 30 days retired, by tide", () =>
    Effect.gen(function*() {
      const memory = yield* Memory
      // The sweep retires every user's due rows, and other files' tests write proposals and expiring facts on their
      // own clocks from the epoch on, in parallel. A year before the epoch, nothing of theirs is ever due.
      yield* TestClock.setTime(DateTime.toEpochMillis(DateTime.makeUnsafe("1969-01-01T00:00:00Z")))
      const { user } = yield* ownerFixture
      const now = yield* DateTime.now
      const fact = yield* memory.write(user.id, OWNER, {
        scope: "you",
        kind: "fact",
        text: "Travelling until Friday.",
        source: "owner",
        expiresAt: DateTime.addDuration(now, Duration.days(1))
      })
      const proposal = yield* memory.write(user.id, CYCLE, {
        scope: "you",
        kind: "lesson",
        text: "Short replies get more likes.",
        source: "outcome"
      })

      yield* TestClock.adjust(Duration.days(2))
      yield* memory.expire
      const afterTwoDays = (yield* memory.get(user.id, proposal.id)).entry.status
      yield* TestClock.adjust(Duration.days(29))
      yield* memory.expire

      const factDetail = yield* memory.get(user.id, fact.id)
      const proposalDetail = yield* memory.get(user.id, proposal.id)
      assert.strictEqual(afterTwoDays, "proposed")
      assert.deepStrictEqual(
        [factDetail.entry.status, factDetail.events.at(-1)?.data, factDetail.events.at(-1)?.by],
        ["retired", { kind: "expired", reason: "expiresAt" }, { kind: "server", reason: "expiry" }]
      )
      assert.deepStrictEqual(
        [proposalDetail.entry.status, proposalDetail.events.at(-1)?.data],
        ["retired", { kind: "expired", reason: "untouched" }]
      )
    }))
})
