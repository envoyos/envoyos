import { afterEach, assert, describe, it } from "@effect/vitest"
import { act } from "react"

import { Sparkline } from "../../src/sparkline.tsx"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(unmountAll)

const render = async (values: ReadonlyArray<number>) => {
  const host = document.createElement("div")
  await act(async () => mount(host).render(<Sparkline values={values} />))
  return host
}

describe("Sparkline", () => {
  it("renders no path for one value, at the full height", async () => {
    const host = await render([4])
    assert.isNull(host.querySelector("path"))
    assert.strictEqual(host.querySelector("svg")?.getBoundingClientRect().height, 40)
  })

  it("draws the line for two values", async () => {
    const host = await render([4, 6])
    assert.isNotNull(host.querySelector("path"))
  })

  it("names itself with rounded bounds when it has no label", async () => {
    const host = await render([0.1 + 0.2, 1_234_567.891])

    assert.strictEqual(
      host.querySelector("svg")!.getAttribute("aria-label"),
      "Last 2 samples, minimum 0.3, maximum 1.2M"
    )
  })
})
