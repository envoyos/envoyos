import { assert, it } from "@effect/vitest"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import { assetDelivery, verifiedAssets } from "../src/Assets.ts"

it("only freezes emitted assets and refuses a mixed deployment", () => {
  const scratch = "research/scratchpad"
  mkdirSync(scratch, { recursive: true })
  const dir = mkdtempSync(join(scratch, "assets-"))
  try {
    mkdirSync(join(dir, "assets"))
    writeFileSync(join(dir, "index.html"), "<head></head>")
    writeFileSync(join(dir, "assets/logo-abcdefgh.png"), "public")
    writeFileSync(join(dir, "assets/main-12345678.js"), "version A")
    assetDelivery().writeBundle({ dir }, { "assets/main-12345678.js": {} })

    const { files } = verifiedAssets(dir)
    assert.isFalse(files.get("/assets/logo-abcdefgh.png")?.immutable)
    assert.isTrue(files.get("/assets/main-12345678.js")?.immutable)
    assert.strictEqual(files.get("/assets/main-12345678.js")?.bytes, 9)

    writeFileSync(join(dir, "assets/main-12345678.js"), "version B")
    assert.throws(() => verifiedAssets(dir), "Asset manifest")
  } finally {
    rmSync(dir, { recursive: true })
  }
})
