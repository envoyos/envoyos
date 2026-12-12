import { afterEach, assert, describe, it, vi } from "@effect/vitest"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { userEvent } from "vitest/browser"

import { ProposalRow } from "../../../../src/tide/memory/proposal-row.tsx"
import { memoryEntry } from "../../../fixtures/memory.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

const roots: Array<Root> = []
afterEach(() => act(() => roots.splice(0).forEach((root) => root.unmount())))

const render = async () => {
  const moves = { onAccept: vi.fn(), onEdit: vi.fn(), onReject: vi.fn() }
  const host = document.body.appendChild(document.createElement("div"))
  const root = createRoot(host)
  roots.push(root)
  const entry = memoryEntry({ kind: "lesson", status: "proposed", source: "skip", text: "Question hooks work." })
  await act(async () => root.render(<ProposalRow entry={entry} {...moves} />))
  const button = (name: string) => [...host.querySelectorAll("button")].find((element) => element.textContent === name)!
  const calls = () => ({
    accept: moves.onAccept.mock.calls,
    edit: moves.onEdit.mock.calls,
    reject: moves.onReject.mock.calls
  })
  return { host, button, calls }
}

describe("ProposalRow", () => {
  it("Accept accepts the entry", async () => {
    const { button, calls } = await render()

    await userEvent.click(button("Accept"))

    assert.deepStrictEqual(calls(), { accept: [[]], edit: [], reject: [] })
  })

  it("Edit then save accepts the edited text", async () => {
    const { host, button, calls } = await render()

    await userEvent.click(button("Edit"))
    await userEvent.fill(host.querySelector("textarea")!, "  Question hooks work on weekdays.  ")
    await userEvent.click(button("Save and accept"))

    assert.deepStrictEqual(calls(), { accept: [], edit: [["Question hooks work on weekdays."]], reject: [] })
  })

  it("Reject passes the reason", async () => {
    const { host, button, calls } = await render()

    await userEvent.click(button("Reject"))
    await userEvent.fill(host.querySelector("textarea")!, "Only one post said so.")
    await userEvent.click(button("Reject"))

    assert.deepStrictEqual(calls(), { accept: [], edit: [], reject: [["Only one post said so."]] })
  })
})
