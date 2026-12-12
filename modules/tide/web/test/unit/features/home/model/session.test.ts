import { assert, describe, it } from "@effect/vitest"
import type { MemoryEventId, MemoryId } from "@envoyos/tide-domain/Ids"
import { MemoryEvent } from "@envoyos/tide-domain/memory/Events"
import * as DateTime from "effect/DateTime"
import { learnedOf } from "../../../../../src/features/home/model/session.ts"

const at = (iso: string) => DateTime.makeUnsafe(iso)
const CYCLE_ID = "cycle_01jf8zq3m27ab8c4d5e6f7g8h1"
const CYCLE = {
  kind: "cycle",
  deviceId: "device_01jf8zq3m27ab8c4d5e6f7g8h1",
  cycleId: CYCLE_ID
} as unknown as MemoryEvent["by"]
const memory = (n: number) => `memory_01jf8zq3m27ab8c4d5e6f7g8h${n}` as MemoryId
const change = (memoryId: MemoryId, data: MemoryEvent["data"], by: MemoryEvent["by"] = CYCLE) => ({
  event: new MemoryEvent({
    id: "mevent_01jf8zq3m27ab8c4d5e6f7g8h1" as MemoryEventId,
    memoryId,
    at: at("2026-12-11T08:00:00Z"),
    by: by as MemoryEvent["by"],
    data
  })
})

describe("learnedOf", () => {
  it("words the notice with learned and proposed counts", () => {
    assert.deepStrictEqual(
      learnedOf(
        [
          change(memory(1), { kind: "created", status: "active" }),
          change(memory(2), { kind: "promoted" }),
          change(memory(3), { kind: "retired", why: null, supersededBy: null }),
          change(memory(4), { kind: "created", status: "proposed" }),
          change(memory(5), { kind: "created", status: "active" }, { kind: "owner" })
        ],
        2,
        CYCLE_ID
      ),
      {
        learned: [memory(1), memory(2), memory(3)],
        proposed: 2,
        words: "Your agent learned 3 things and proposes 2."
      }
    )
  })

  it("words the notice with proposals only", () => {
    assert.deepStrictEqual(learnedOf([], 2, CYCLE_ID), {
      learned: [],
      proposed: 2,
      words: "2 proposals wait for you."
    })
  })
})
