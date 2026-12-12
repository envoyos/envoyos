import { afterEach, assert, describe, it, vi } from "@effect/vitest"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { userEvent } from "vitest/browser"

import { type MatchCandidate, MatchQuestion } from "../../../../src/tide/suggestions/match-question.tsx"
import { ACCOUNT, postCardOf, suggestionOf } from "../../../fixtures/suggestions.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

const roots: Array<Root> = []
afterEach(() => act(() => roots.splice(0).forEach((root) => root.unmount())))

const FIRST = { card: postCardOf("101", "Typed errors are documentation!"), similarity: 0.9 }
const SECOND = { card: postCardOf("102", "Errors as documentation."), similarity: 0.6 }

const render = async (candidates: ReadonlyArray<MatchCandidate>) => {
  const onConfirm = vi.fn()
  const onReject = vi.fn()
  const host = document.body.appendChild(document.createElement("div"))
  const root = createRoot(host)
  roots.push(root)
  await act(async () =>
    root.render(
      <MatchQuestion
        suggestion={suggestionOf()}
        account={ACCOUNT}
        candidates={candidates}
        onConfirm={onConfirm}
        onReject={onReject}
      />
    )
  )
  const button = (name: string) =>
    [...host.querySelectorAll("button")].filter((element) => element.textContent?.trim() === name)
  return { onConfirm, onReject, button }
}

describe("MatchQuestion", () => {
  it("Yes confirms the candidate", async () => {
    const { onConfirm, button } = await render([FIRST])

    await userEvent.click(button("Yes")[0]!)

    assert.deepStrictEqual(onConfirm.mock.calls, [["101"]])
  })

  it("No rejects it", async () => {
    const { onReject, button } = await render([FIRST])

    await userEvent.click(button("No")[0]!)

    assert.deepStrictEqual(onReject.mock.calls, [["101"]])
  })

  it("Neither rejects both candidates", async () => {
    const { onReject, button } = await render([FIRST, SECOND])

    await userEvent.click(button("Neither")[0]!)

    assert.deepStrictEqual(onReject.mock.calls, [["101"], ["102"]])
  })
})
