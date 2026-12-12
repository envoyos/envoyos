import { assert, describe, it } from "@effect/vitest"

import { formatBytes } from "../../../../src/tide/settings/usage-bar.tsx"

describe("formatBytes", () => {
  it.each([
    ["nothing", 0, "0 bytes"],
    ["under a kilobyte", 812, "812 bytes"],
    ["kilobytes, one decimal", 1536, "1.5 KB"],
    ["a whole megabyte", 1024 * 1024, "1 MB"],
    ["gigabytes", 1.25 * 1024 ** 3, "1.3 GB"]
  ])("%s", (_, bytes, expected) => {
    assert.strictEqual(formatBytes(bytes), expected)
  })
})
