import { assert, describe, it } from "@effect/vitest"
import type { MemoryId, SuggestionId } from "@envoyos/tide-domain/Ids"
import {
  ACTION_BUTTONS,
  ACTION_ID_LENGTH,
  actionExpiresAt,
  actionIdFrom,
  SINGLE_USE,
  type TelegramActionTag
} from "@envoyos/tide-domain/telegram/Actions"
import * as DateTime from "effect/DateTime"

const NOON = DateTime.makeUnsafe("2026-12-12T12:00:00Z")
const SUGGESTION = "suggestion_01h455vb4pex5vsknk084sn02q" as SuggestionId

describe("actionExpiresAt", () => {
  it("gives a window action the suggestion's expiry", () => {
    const ends = DateTime.makeUnsafe("2026-12-12T13:40:00Z")

    const at = actionExpiresAt({ _tag: "windowKeep", suggestionId: SUGGESTION }, NOON, ends)

    assert.strictEqual(DateTime.formatIso(at), "2026-12-12T13:40:00.000Z")
  })

  it("gives a proposal's buttons 30 days", () => {
    const at = actionExpiresAt(
      { _tag: "memoryAccept", memoryId: "memory_01h455vb4pex5vsknk084sn02q" as MemoryId },
      NOON,
      null
    )

    assert.strictEqual(DateTime.formatIso(at), "2027-01-11T12:00:00.000Z")
  })
})

describe("SINGLE_USE", () => {
  it("makes every move single use, and asking again repeatable", () => {
    const repeatable = (Object.keys(ACTION_BUTTONS) as Array<TelegramActionTag>).filter((tag) => !SINGLE_USE.has(tag))

    assert.deepStrictEqual(repeatable, ["windowAnother", "angleAnother", "briefAsk"])
  })
})

describe("ACTION_BUTTONS", () => {
  it("keeps the longest callback data under 63 bytes", () => {
    const longest = Math.max(...Object.values(ACTION_BUTTONS).map((id) => id.length)) + 1 + ACTION_ID_LENGTH

    assert.strictEqual(longest, 15)
  })
})

describe("actionIdFrom", () => {
  it.each<[string, ReadonlyArray<number>, string]>([
    ["makes twelve zeros from zero bits", [0, 0, 0, 0, 0, 0, 0, 0], "000000000000"],
    ["makes twelve Zs from every bit set", [255, 255, 255, 255, 255, 255, 255, 255], "ZZZZZZZZZZZZ"]
  ])("%s", (_name, bytes, expected) => {
    assert.strictEqual(actionIdFrom(new Uint8Array(bytes)), expected)
  })
})
