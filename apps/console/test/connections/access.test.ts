/**
 * Tests which operations each access level grants.
 */
import { assert, it } from "@effect/vitest"

import { accessLevels } from "../../src/features/connections/model/access.ts"

const operation = (name: string, risk: string) => ({
  name,
  risk,
  description: name,
  provider: "github",
  target: "repository",
  approval: risk !== "read"
})

const operations = [operation("list", "read"), operation("get", "read"), operation("create", "write")]

it("keeps every change out of read only access", () => {
  assert.deepStrictEqual(accessLevels({ required: ["list"], optional: ["get", "create"] }, operations), {
    read: ["list", "get"],
    change: ["list", "get", "create"]
  })
})

it("offers no read only access to an app that must change things", () => {
  assert.deepStrictEqual(accessLevels({ required: ["list", "create"], optional: ["get"] }, operations), {
    change: ["list", "create", "get"]
  })
})
