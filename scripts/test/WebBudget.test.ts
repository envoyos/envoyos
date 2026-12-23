import { assert, it } from "@effect/vitest"

import { landingCost, type OutputFile } from "../web/Budget.ts"

const chunk = (
  fileName: string,
  code: string,
  fields: Partial<Omit<Extract<OutputFile, { type: "chunk" }>, "type">>
) => ({
  type: "chunk" as const,
  fileName,
  code,
  isEntry: false,
  imports: [],
  moduleIds: [],
  ...fields
})

const output = (html: string): ReadonlyArray<OutputFile> => [
  { type: "asset", fileName: "index.html", source: html },
  chunk("assets/index-a1.js", "entry", {
    isEntry: true,
    moduleIds: ["/app/src/client.tsx", "/app/src/routes/__root.tsx"],
    viteMetadata: { importedCss: new Set(["assets/index-c1.css"]) }
  }),
  chunk("assets/routes-b2.js", "route", {
    imports: ["assets/motion-d4.js"],
    moduleIds: ["/app/src/routes/index.tsx?tsr-split=component"]
  }),
  chunk("assets/motion-d4.js", "motion", { moduleIds: ["/app/node_modules/motion/index.js"] }),
  chunk("assets/three-e5.js", "three".repeat(500), { moduleIds: ["/app/node_modules/three/index.js"] }),
  { type: "asset", fileName: "assets/index-c1.css", source: "body{}" }
]

const landing = { route: "/", document: "index.html", modules: ["src/routes/index.tsx"], bytes: 1 }

it("counts a dynamic landing chunk with its imports and reports it late until preloaded", () => {
  const cost = landingCost(output("<head></head>"), landing, "/app")

  assert.sameMembers(
    [...cost.files],
    ["assets/index-a1.js", "assets/index-c1.css", "assets/routes-b2.js", "assets/motion-d4.js"]
  )
  assert.sameMembers([...cost.late], ["assets/routes-b2.js", "assets/motion-d4.js"])

  const preloaded = landingCost(
    output(
      "<head><link rel=\"modulepreload\" crossorigin href=\"/assets/routes-b2.js\">" +
        "<link rel=\"modulepreload\" crossorigin href=\"/assets/motion-d4.js\"></head>"
    ),
    landing,
    "/app"
  )

  assert.deepStrictEqual(preloaded.late, [])
})

it("leaves lazy chunks out of the compressed bytes", () => {
  const files = output("<head></head>")
  const { bytes } = landingCost(files, landing, "/app")
  const withoutThree = landingCost(files.filter((file) => file.fileName !== "assets/three-e5.js"), landing, "/app")

  assert.strictEqual(bytes, withoutThree.bytes)
  assert.isAbove(bytes, landingCost(files, { ...landing, modules: [] }, "/app").bytes)
})

it("names a landing module that no chunk holds", () => {
  const files = output("<head></head>")

  assert.deepStrictEqual(landingCost(files, landing, "/app").missing, [])
  assert.deepStrictEqual(
    landingCost(files, { ...landing, modules: ["src/routes/__root.tsx", "src/routes/home.tsx"] }, "/app").missing,
    ["src/routes/home.tsx"]
  )
})
