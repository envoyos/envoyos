import { assert, it } from "@effect/vitest"

import { layoutFailures, type LayoutRule } from "../web/LayoutScreens.ts"

const chunk = (fileName: string, moduleIds: ReadonlyArray<string>, imports: ReadonlyArray<string> = []) => ({
  type: "chunk" as const,
  fileName,
  imports,
  moduleIds
})

const output = (shell: ReadonlyArray<string>) => [
  chunk("assets/app-a1.js", ["/app/src/routes/_app.tsx?tsr-split=component"], ["assets/shell-b2.js"]),
  chunk("assets/shell-b2.js", shell),
  chunk("assets/logs-c3.js", ["/app/src/features/observability/atoms/logs.ts"])
]

const rule: LayoutRule = {
  layout: "src/routes/_app.tsx",
  name: "page atoms",
  leaks: /^src\/features\/(?!home\/)[^/]+\/atoms\//,
  known: []
}

it("passes a layout that loads only its own atoms", () => {
  assert.deepStrictEqual(layoutFailures(output(["/app/src/features/home/atoms/overview.ts"]), "/app", rule), [])
})

it("fails on a page's atoms that a static import plants in the layout", () => {
  const planted = output(["/app/src/features/home/atoms/overview.ts", "/app/src/features/data/atoms/cache.ts"])

  assert.deepStrictEqual(layoutFailures(planted, "/app", rule), [
    "src/routes/_app.tsx loads page atoms: src/features/data/atoms/cache.ts"
  ])
  assert.deepStrictEqual(layoutFailures(planted, "/app", { ...rule, known: ["src/features/data/atoms/"] }), [])
})

it("fails on a known leak that is gone, so the list shrinks", () => {
  assert.deepStrictEqual(layoutFailures(output([]), "/app", { ...rule, known: ["src/features/data/atoms/"] }), [
    "src/routes/_app.tsx no longer loads these page atoms, so drop them from its known leaks: src/features/data/atoms/"
  ])
})
