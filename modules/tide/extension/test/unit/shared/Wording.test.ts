import { assert, describe, it } from "@effect/vitest"
import { driftOf, retryWords, sizeOf, stateOf, whenOf } from "../../../src/shared/Wording.ts"

describe("whenOf", () => {
  const now = Date.UTC(2026, 11, 9, 12)

  it.each([
    [now - 10_000, "just now"],
    [now - 2 * 60_000, "2 minutes ago"],
    [now + 5 * 60_000, "in 5 minutes"],
    [now - 3 * 3_600_000, "3 hours ago"],
    [now - 26 * 3_600_000, "yesterday"]
  ])("%i: %s", (at, expected) => {
    assert.strictEqual(whenOf(at, now), expected)
  })
})

describe("sizeOf", () => {
  it.each([
    [512, "512 B"],
    [3_400, "3.4 KB"],
    [820_000, "820 KB"],
    [3_400_000, "3.4 MB"],
    [2_000_000_000, "2.0 GB"]
  ])("%i: %s", (bytes, expected) => {
    assert.strictEqual(sizeOf(bytes), expected)
  })
})

describe("retryWords", () => {
  const now = Date.UTC(2026, 11, 9, 12)

  it.each([
    [now + 14 * 60_000, "Trying again in 14 minutes."],
    [now + 20_000, "Trying again now."],
    [null, "Trying again now."]
  ])("%s: %s", (retryAt, expected) => {
    assert.strictEqual(retryWords(retryAt, now), expected)
  })
})

describe("stateOf", () => {
  const now = Date.UTC(2026, 11, 9, 12)
  const live = { paused: false, offline: false, connection: "connected", lastError: null, retryAt: null } as const

  it.each(
    [
      ["connected", live, { tone: "live", label: "Live", detail: null }],
      [
        "paused while offline: paused",
        { ...live, paused: true, offline: true },
        { tone: "paused", label: "Paused", detail: "Nothing is captured while paused." }
      ],
      [
        "offline with tide unreachable: offline",
        { ...live, offline: true, connection: "unreachable" },
        { tone: "info", label: "Offline", detail: "Nothing is sent. Captures stay here." }
      ],
      [
        "unreachable: when it tries again, as its own sentence",
        {
          ...live,
          connection: "unreachable",
          lastError: { at: now, message: "Can't reach tide." },
          retryAt: now + 14 * 60_000
        },
        { tone: "paused", label: "Can't reach tide", detail: "Trying again in 14 minutes." }
      ],
      [
        "device refused: the reason",
        {
          ...live,
          connection: "rejected",
          lastError: { at: now, message: "This device can't upload captures. Pair it again with a new code." }
        },
        {
          tone: "danger",
          label: "Pair again",
          detail: "This device can't upload captures. Pair it again with a new code."
        }
      ],
      [
        "not paired",
        { ...live, connection: "none" },
        { tone: "neutral", label: "Not connected", detail: "Pair with a code from tide's Settings, Devices." }
      ]
    ] as const
  )("%s", (_name, status, expected) => {
    assert.deepStrictEqual(stateOf(status, now), expected)
  })
})

describe("driftOf", () => {
  it("nothing failed and nothing unknown: no warning", () => {
    assert.strictEqual(driftOf({ failures: 0, unknown: 0 }), null)
  })

  it("one failure: says so", () => {
    assert.strictEqual(
      driftOf({ failures: 1, unknown: 0 }),
      "X may have changed something today: 1 thing in X's responses couldn't be read. tide keeps them and shows the details in Settings, Extension."
    )
  })

  it("unknown requests and failures: both, joined", () => {
    assert.strictEqual(
      driftOf({ failures: 3, unknown: 2 }),
      "X may have changed something today: 3 things in X's responses couldn't be read, and 2 requests on pages tide reads had a name it doesn't know. tide keeps them and shows the details in Settings, Extension."
    )
  })
})
