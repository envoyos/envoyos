import { assert, describe, it } from "@effect/vitest"
import { extensionDeviceName } from "../../../../../src/features/settings/model/pairing.ts"

describe("extensionDeviceName", () => {
  it.each([
    [
      "Chrome on a Mac",
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36",
      "Chrome on macOS"
    ],
    [
      "Edge on Windows, though it says Chrome too",
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0",
      "Edge on Windows"
    ],
    [
      "Opera on Linux",
      "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 OPR/118.0.0.0",
      "Opera on Linux"
    ],
    [
      "ChromeOS, though it says Linux too",
      "Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36",
      "Chrome on ChromeOS"
    ],
    ["nothing to read", "", "Chrome on this computer"]
  ])("%s", (_, userAgent, expected) => {
    assert.strictEqual(extensionDeviceName(userAgent), expected)
  })
})
