import { afterEach, assert, describe, it } from "@effect/vitest"
import { act } from "react"

import { ProviderMark } from "../../src/provider-mark.tsx"
import { mount, unmountAll } from "./mount.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(unmountAll)

const box = async (provider: string) => {
  const host = document.createElement("div")
  host.style.display = "flex"
  await act(async () => mount(host).render(<ProviderMark provider={provider} />))
  const { width, height } = host.firstElementChild!.getBoundingClientRect()
  return { width, height }
}

describe("ProviderMark", () => {
  it("reserves the same box for an unknown provider", async () => {
    assert.deepStrictEqual(await box("some-new-provider"), await box("anthropic"))
  })
})
