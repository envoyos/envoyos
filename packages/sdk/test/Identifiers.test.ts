import { assert, describe, it } from "@effect/vitest"

import * as Identifiers from "../src/Identifiers.ts"

const uuid = "0b6f7c1e-8a52-4c1e-9a7d-3c2f1b0e4d5a"
const installation = (id: Identifiers.InstallationId) => id

describe("Identifiers", () => {
  it("keeps IDs of different resources apart", () => {
    const run = Identifiers.RunId.make(uuid)

    // @ts-expect-error a RunId is not an InstallationId
    installation(run)
    // @ts-expect-error an unbranded string is not an InstallationId
    installation(uuid)

    assert.strictEqual(installation(Identifiers.InstallationId.make(uuid)), uuid)
  })
})
