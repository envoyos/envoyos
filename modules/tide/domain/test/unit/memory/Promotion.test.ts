import { assert, describe, it } from "@effect/vitest"
import type { DeviceId } from "@envoyos/tide-domain/Ids"
import { promotion, retirement, seenAfter, statusOnArrival } from "@envoyos/tide-domain/memory/Promotion"

describe("statusOnArrival", () => {
  it.each(
    [
      ["owner", "lesson", "skip", 1, "active"],
      ["owner", "brief", "owner", 1, "active"],
      ["cycle", "fact", "chat", 1, "active"],
      ["cycle", "preference", "chat", 1, "active"],
      ["cycle", "idea", "chat", 1, "active"],
      ["cycle", "fact", "agent", 1, "active"],
      ["cycle", "idea", "note", 1, "active"],
      ["cycle", "example", "outcome", 1, "active"],
      ["cycle", "preference", "edit", 2, "proposed"],
      ["cycle", "lesson", "skip", 2, "proposed"],
      ["cycle", "preference", "edit", 3, "active"],
      ["cycle", "lesson", "outcome", 3, "active"],
      ["cycle", "lesson", "chat", 1, "proposed"],
      ["cycle", "brief", "chat", 5, "proposed"],
      ["cycle", "brief", "agent", 1, "proposed"],
      ["model", "fact", "agent", 5, "proposed"],
      ["ask", "preference", "chat", 1, "proposed"],
      ["server", "fact", "outcome", 3, "proposed"]
    ] as const
  )("%s %s from %s seen %i: %s", (author, kind, source, seenCount, expected) => {
    assert.strictEqual(statusOnArrival(author, kind, source, seenCount), expected)
  })
})

describe("promotion", () => {
  it.each(
    [
      ["the owner on a brief", "owner", "brief", 1, { _tag: "Allowed" }],
      ["the cycle on a brief", "cycle", "brief", 5, { _tag: "OwnerOnly" }],
      ["the cycle on a lesson seen 2", "cycle", "lesson", 2, { _tag: "NotEnoughSignals", seenCount: 2, needed: 3 }],
      ["the cycle on a lesson seen 3", "cycle", "lesson", 3, { _tag: "Allowed" }],
      ["the cycle on a fact seen 1", "cycle", "fact", 1, { _tag: "Allowed" }],
      ["a model on a preference seen 5", "model", "preference", 5, { _tag: "OwnerOnly" }]
    ] as const
  )("%s", (_name, author, kind, seenCount, expected) => {
    assert.deepStrictEqual(promotion({ kind, seenCount }, author), expected)
  })
})

describe("retirement", () => {
  const device = "device_01jf8zq3m27ab8c4d5e6f7g8h1" as DeviceId

  it.each(
    [
      ["the owner on the cycle's entry", { kind: "cycle", deviceId: device }, "owner", "retire"],
      ["the cycle on its own lesson", { kind: "cycle", deviceId: device }, "cycle", "retire"],
      ["the cycle on the owner's preference", { kind: "owner" }, "cycle", "propose"],
      ["ask on the cycle's entry", { kind: "cycle", deviceId: device }, "ask", "propose"]
    ] as const
  )("%s: %s", (_name, author, by, expected) => {
    assert.strictEqual(retirement({ author }, by), expected)
  })
})

describe("seenAfter", () => {
  it.each(
    [
      [2, "reinforce", 3],
      [1, "contradict", 0],
      [0, "contradict", 0]
    ] as const
  )("%i, %s: %i", (seenCount, signal, expected) => {
    assert.strictEqual(seenAfter(seenCount, signal), expected)
  })
})
