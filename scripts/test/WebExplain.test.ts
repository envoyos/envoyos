import { assert, it } from "@effect/vitest"
import { gzipSync } from "node:zlib"

import { explain } from "../web/Explain.ts"

const code = "export const page = 1;".repeat(40)

const output = [
  {
    type: "chunk" as const,
    fileName: "assets/index-a1.js",
    code,
    modules: {
      "/app/src/routes/index.tsx?tsr-split=component": { renderedLength: 300 },
      "/app/node_modules/.pnpm/react@19/node_modules/react/index.js": { renderedLength: 600 },
      "/repo/packages/ui/src/button.tsx": { renderedLength: 100 }
    }
  },
  {
    type: "chunk" as const,
    fileName: "assets/lazy-b2.js",
    code,
    modules: { "/app/src/features/logs/atoms/logs.ts": { renderedLength: 10 } }
  },
  { type: "asset" as const }
]

it("splits a landing chunk's compressed bytes over its modules and packages", () => {
  const total = gzipSync(code).length
  const { modules, packages } = explain(output, ["assets/index-a1.js"], "/app")

  assert.deepStrictEqual(modules.map((share) => share.name), [
    "react/index.js",
    "src/routes/index.tsx",
    "packages/ui/src/button.tsx"
  ])
  assert.deepStrictEqual(packages.map((share) => share.name), ["react", "app", "@envoyos/ui"])
  assert.strictEqual(modules[0]!.bytes, Math.round(total * 0.6))
})
