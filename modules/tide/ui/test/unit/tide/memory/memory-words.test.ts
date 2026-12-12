import { assert, describe, it } from "@effect/vitest"
import type { ConversationId, CycleId, DeviceId } from "@envoyos/tide-domain/Ids"
import * as DateTime from "effect/DateTime"

import { fieldWords, sourceWords } from "../../../../src/tide/memory/memory-words.ts"
import { memoryEntry } from "../../../fixtures/memory.ts"

const SUNDAY_CYCLE = "cycle_01jf8zq3m27ab8c4d5e6f7g8h1" as CycleId
const DEVICE = "device_01jf8zq3m27ab8c4d5e6f7g8h1" as DeviceId

describe("sourceWords", () => {
  it("words a lesson from 3 skips", () => {
    const entry = memoryEntry({
      kind: "lesson",
      source: "skip",
      seenCount: 3,
      author: { kind: "cycle", deviceId: DEVICE }
    })

    assert.strictEqual(sourceWords(entry), "From 3 skips")
  })

  it("words an entry from the Sunday review", () => {
    const entry = memoryEntry({
      kind: "lesson",
      source: "agent",
      author: { kind: "cycle", deviceId: DEVICE, cycleId: SUNDAY_CYCLE }
    })

    assert.strictEqual(sourceWords(entry, new Set([SUNDAY_CYCLE])), "From the Sunday review")
  })

  it("words an entry from Ask with its day", () => {
    const entry = memoryEntry({
      source: "chat",
      author: { kind: "ask", conversationId: "conversation_01jf8zq3m27ab8c4d5e6f7g8h1" as ConversationId, model: "m" }
    })

    assert.strictEqual(sourceWords(entry), "From Ask, 11 Dec")
  })

  it("words an imported entry", () => {
    const entry = memoryEntry({ author: { kind: "server", reason: "import" } })

    assert.strictEqual(sourceWords(entry), "Imported")
  })
})

describe("fieldWords", () => {
  it("words a goal's data", () => {
    const goal = { _tag: "goal", followers: 5000, by: DateTime.makeUnsafe("2027-06-30T00:00:00Z") } as const

    assert.strictEqual(fieldWords("goal", goal), "5,000 followers by 30 June 2027")
  })

  it("words pillars as a list", () => {
    const pillars = { _tag: "pillars", values: ["Effect", "TypeScript", "design"] } as const

    assert.strictEqual(fieldWords("pillars", pillars), "Effect, TypeScript and design")
  })
})
