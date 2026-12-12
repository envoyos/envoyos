import { assert, describe, layer } from "@effect/vitest"
import { CycleRunning, NotFound } from "@envoyos/tide-domain/Errors"
import type { DeviceId } from "@envoyos/tide-domain/Ids"
import * as ChatTest from "effect/chat/ChatTest"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as TestClock from "effect/testing/TestClock"
import { Accounts } from "../../../../src/modules/accounts/Accounts.ts"
import { Cycles } from "../../../../src/modules/cycles/Cycles.ts"
import { Memory } from "../../../../src/modules/memory/Memory.ts"
import { Suggestions } from "../../../../src/modules/suggestions/Suggestions.ts"
import { TelegramActions } from "../../../../src/modules/telegram/TelegramActions.ts"
import { accountInput } from "../../../fixtures/Accounts.ts"
import { linkedUser } from "../../../fixtures/Telegram.ts"
import { ownerFixture } from "../../../fixtures/Users.ts"
import { TestFeatures } from "../../../utils/TestFeatures.ts"

const LAPTOP = "device_01m9d3xr80f8dr5gymwqvafe69" as DeviceId
const PHONE = "device_01m9d3xr80f8dr5gymwqvafe70" as DeviceId
const BY = { deviceId: LAPTOP, client: "T3 Code 1.0" }
const SAVE = { dryRun: false }

layer(TestFeatures)("Cycles", (it) => {
  describe("start", () => {
    it.effect("a second start while the first runs: CycleRunning with the first's id and start", () =>
      Effect.gen(function*() {
        const cycles = yield* Cycles
        const { user } = yield* ownerFixture
        const first = yield* cycles.start(user.id, BY, "automation")

        const error = yield* cycles.start(user.id, BY, "manual").pipe(Effect.flip)

        assert.deepStrictEqual(
          error,
          new CycleRunning({ cycleId: first.cycle.id, startedAt: first.cycle.startedAt })
        )
      }))

    it.effect("a cycle running for 3 hours: abandoned by the next start, which runs", () =>
      Effect.gen(function*() {
        const cycles = yield* Cycles
        const { user } = yield* ownerFixture
        const stale = yield* cycles.start(user.id, BY, "automation")
        yield* TestClock.adjust(Duration.hours(3))

        const next = yield* cycles.start(user.id, BY, "automation")
        const listed = yield* cycles.list(user.id, 10)

        assert.deepStrictEqual(next.abandoned, stale.cycle.id)
        assert.deepStrictEqual(listed.map((cycle) => [cycle.id, cycle.status]), [
          [next.cycle.id, "running"],
          [stale.cycle.id, "abandoned"]
        ])
      }))
  })

  describe("finish", () => {
    it.effect("what this cycle wrote, counted per account; writes outside it left out", () =>
      Effect.gen(function*() {
        const cycles = yield* Cycles
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput("envoy1084"))
        const started = yield* cycles.start(user.id, BY, "manual")
        const inCycle = { kind: "cycle", deviceId: LAPTOP, cycleId: started.cycle.id } as const
        const outside = { kind: "cycle", deviceId: LAPTOP } as const
        const post = { account: account.id, kind: "post", draft: { kind: "post", text: "Typed errors" } } as const
        yield* (yield* Suggestions).create(user.id, inCycle, post, SAVE)
        yield* (yield* Suggestions).create(user.id, outside, post, SAVE)
        yield* (yield* Memory).write(user.id, inCycle, {
          scope: "you",
          kind: "idea",
          text: "A thread on typed errors.",
          source: "agent"
        })

        const finished = yield* cycles.finish(user.id, LAPTOP, started.cycle.id, "One post, one idea.")

        assert.deepStrictEqual(
          [finished.status, finished.summary, finished.counts],
          ["finished", "One post, one idea.", {
            accounts: [
              {
                accountId: null,
                suggestions: { created: 0, updated: 0, withdrawn: 0 },
                memory: { written: 1, promoted: 0, retired: 0 }
              },
              {
                accountId: account.id,
                suggestions: { created: 1, updated: 0, withdrawn: 0 },
                memory: { written: 0, promoted: 0, retired: 0 }
              }
            ]
          }]
        )
      }))

    it.effect("reports three entries with Undo and counts the rest, distinguishing a promotion from a new entry", () =>
      Effect.gen(function*() {
        const { thread, user } = yield* linkedUser
        const cycles = yield* Cycles
        const memory = yield* Memory
        const chat = yield* ChatTest.ChatTest
        const idea = { scope: "you", kind: "idea", source: "agent" } as const
        const proposal = yield* memory.write(
          user.id,
          { kind: "model", model: "small", job: "personSummary" },
          { ...idea, text: "A fourth idea." }
        )
        const { cycle } = yield* cycles.start(user.id, BY, "chat")
        const inCycle = { kind: "cycle", deviceId: LAPTOP, cycleId: cycle.id } as const
        yield* memory.write(user.id, inCycle, { ...idea, text: "A first idea." })
        yield* TestClock.adjust("1 second")
        yield* memory.write(user.id, inCycle, { ...idea, text: "A second idea." })
        yield* TestClock.adjust("1 second")
        yield* memory.write(user.id, inCycle, { ...idea, text: "A third idea." })
        yield* TestClock.adjust("1 second")
        yield* memory.promote(user.id, inCycle, proposal.id)

        yield* cycles.finish(user.id, LAPTOP, cycle.id, "Four ideas.")
        const [message] = yield* chat.messages(thread)
        assert.strictEqual(
          message!.text,
          "**What tide learned this cycle**\n\n1. Now active: A fourth idea.\n" +
            "2. Saved: A third idea.\n3. Saved: A second idea.\n\nAnd 1 more entry in Memory.\n\nUndo what's wrong."
        )
        const undo = yield* chat.click(message!.id, "lu")
        assert.deepStrictEqual(yield* (yield* TelegramActions).take(user.id, undo.value!), {
          _tag: "Action",
          action: { _tag: "learnedUndo", memoryId: proposal.id, was: "promoted" }
        })
      }))

    it.effect("finished from another device: NotFound", () =>
      Effect.gen(function*() {
        const cycles = yield* Cycles
        const { user } = yield* ownerFixture
        const started = yield* cycles.start(user.id, BY, "automation")

        const error = yield* cycles.finish(user.id, PHONE, started.cycle.id, "Done.").pipe(Effect.flip)

        assert.deepStrictEqual(error, new NotFound({ resource: "cycle", id: started.cycle.id }))
      }))
  })

  describe("missed", () => {
    it.effect("14 hours after the last finished cycle: one alert, then none until another finishes and 14 hours pass", () =>
      Effect.gen(function*() {
        const cycles = yield* Cycles
        const chat = yield* ChatTest.ChatTest
        const { thread, user } = yield* linkedUser
        // Chat cycles send no summary, so the chat holds only the alerts.
        const first = yield* cycles.start(user.id, BY, "chat")
        yield* cycles.finish(user.id, LAPTOP, first.cycle.id, "Talked.")
        yield* TestClock.adjust(Duration.hours(14))

        const alerted = yield* cycles.missed(user.id)
        yield* TestClock.adjust(Duration.hours(1))
        const again = yield* cycles.missed(user.id)
        const second = yield* cycles.start(user.id, BY, "chat")
        yield* cycles.finish(user.id, LAPTOP, second.cycle.id, "Talked again.")
        yield* TestClock.adjust(Duration.hours(14))
        const afterTheNext = yield* cycles.missed(user.id)
        const messages = yield* chat.messages(thread)

        assert.deepStrictEqual([alerted, again, afterTheNext], [1, 0, 1])
        // The file's tests share one clock, so the time of day in each message is left out.
        assert.deepStrictEqual(
          messages.map((message) => message.text.replace(/\(the last at .*\)/, "(…)")),
          [
            "No tide cycle has finished for 14 hours (…). Is T3 Code running?",
            "No tide cycle has finished for 14 hours (…). Is T3 Code running?"
          ]
        )
      }))
  })
})
