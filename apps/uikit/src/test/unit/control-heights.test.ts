/// <reference types="node" />
import { assert, it } from "@effect/vitest"
import { readFileSync } from "node:fs"

const root = new URL("../../", import.meta.url)
const tokens = readFileSync(new URL("../../../packages/ui/styles/index.css", root), "utf8")

const token = (name: string) => tokens.match(new RegExp(`--control-${name}: (\\d+)px;`))?.[1]

// The props tables state heights in words, so they drift unless something compares them with the tokens.
it("props tables state the control heights the tokens set", () => {
  const heights = `${token("sm")}, ${token("md")} or ${token("lg")}px tall. md and lg grow to ${token("touch")}px`
  const pages = ["input", "select", "native-select", "segmented-control"]

  const stale = pages.filter((page) =>
    !readFileSync(new URL(`pages/components/${page}.tsx`, root), "utf8").includes(heights)
  )

  assert.deepStrictEqual(stale, [])
})
