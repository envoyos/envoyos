import { assert, describe, expect, it, vi } from "@effect/vitest"
import { MediaId } from "@envoyos/tide-domain/Ids"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { userEvent } from "vitest/browser"

import { SuggestionEditor, type SuggestionEditorProps } from "../../../../src/tide/suggestions/suggestion-editor.tsx"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

const THREAD = { kind: "thread", parts: [{ text: "First." }, { text: "Second." }, { text: "Third." }] } as const

const render = async (props: Partial<SuggestionEditorProps>) => {
  const host = document.body.appendChild(document.createElement("div"))
  await act(async () =>
    createRoot(host).render(
      <SuggestionEditor kind="thread" draft={THREAD} limit={280} onSave={vi.fn()} onCancel={vi.fn()} {...props} />
    )
  )
  const button = (name: string) =>
    [...host.querySelectorAll("button")].find((element) =>
      (element.getAttribute("aria-label") ?? element.textContent?.trim()) === name
    )!
  const field = (name: string) => host.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[aria-label="${name}"]`)!
  return { host, button, field }
}

describe("SuggestionEditor", () => {
  it("adds a ready reply without replacing the idea", async () => {
    const saved: Array<unknown> = []
    const { host, button, field } = await render({
      kind: "reply",
      draft: { kind: "reply", angle: "Ask about retries." },
      onSave: (draft) => saved.push(draft)
    })
    assert.strictEqual(host.querySelectorAll("textarea").length, 1)
    await userEvent.click(button("Add a ready reply"))
    assert.strictEqual(document.activeElement, field("Ready reply"))
    await userEvent.fill(field("Ready reply"), "Did retrying help?")
    await userEvent.click(button("Save"))
    assert.deepStrictEqual(saved, [{ kind: "reply", angle: "Ask about retries.", text: "Did retrying help?" }])
  })

  it("a thread: moved, removed and added posts come back in their new order, trimmed", async () => {
    const onSave = vi.fn()
    const { host, button } = await render({ onSave })

    await userEvent.click(button("Move post 3 up"))
    await userEvent.click(button("Remove post 1"))
    await userEvent.click(button("Add post"))
    const fields = host.querySelectorAll("textarea")
    await userEvent.fill(fields[2]!, "  Fourth.  ")
    await userEvent.click(button("Save"))

    assert.deepStrictEqual(onSave.mock.calls, [[{
      kind: "thread",
      parts: [{ text: "Third." }, { text: "Second." }, { text: "Fourth." }]
    }]])
  })

  it("won't save a thread with an empty part", async () => {
    const { button } = await render({})

    await userEvent.click(button("Add post"))

    assert.isTrue(button("Save").disabled)
  })

  it("nothing changed: Save is off", async () => {
    const { button } = await render({})

    assert.isTrue(button("Save").disabled)
  })

  it("a post emptied: Save is off", async () => {
    const { field, button } = await render({ kind: "post", draft: { kind: "post", text: "Ship it." } })

    await userEvent.fill(field("Post"), "   ")

    assert.isTrue(button("Save").disabled)
  })

  it("edits an article's headings and parts", async () => {
    const onSave = vi.fn()
    const { field, button } = await render({
      kind: "article",
      draft: { kind: "article", title: "Old title", parts: [{ text: "Body." }] },
      onSave
    })

    await userEvent.fill(field("Title"), "New title")
    await userEvent.fill(field("Section 1 heading"), "Why")
    await userEvent.click(button("Add section"))
    await userEvent.fill(field("Section 2"), "More.")
    await userEvent.click(button("Save"))

    assert.deepStrictEqual(onSave.mock.calls, [[{
      kind: "article",
      title: "New title",
      parts: [{ heading: "Why", text: "Body." }, { text: "More." }]
    }]])
  })

  it("edits a video idea's hook and beats", async () => {
    const onSave = vi.fn()
    const { field, button } = await render({
      kind: "videoIdea",
      draft: { kind: "videoIdea", hook: "Old hook", beats: ["One"] },
      onSave
    })

    await userEvent.fill(field("Hook"), "New hook")
    await userEvent.click(button("Add beat"))
    await userEvent.fill(field("Beat 2"), "Two")
    await userEvent.fill(field("Length"), "60 s")
    await userEvent.click(button("Save"))

    assert.deepStrictEqual(onSave.mock.calls, [[{
      kind: "videoIdea",
      hook: "New hook",
      beats: ["One", "Two"],
      length: "60 s"
    }]])
  })

  it("edits a visual's brief and caption", async () => {
    const onSave = vi.fn()
    const { field, button } = await render({
      kind: "visual",
      draft: { kind: "visual", brief: "A chart" },
      onSave
    })

    await userEvent.fill(field("Image to make"), "A bar chart of retries")
    await userEvent.fill(field("Caption"), "Fewer retries.")
    await userEvent.click(button("Save"))

    assert.deepStrictEqual(onSave.mock.calls, [[{
      kind: "visual",
      brief: "A bar chart of retries",
      caption: "Fewer retries."
    }]])
  })

  it("an image added to a thread's second post uploads to that post and is saved with it", async () => {
    const onSave = vi.fn()
    const sent = vi.fn((part: number) =>
      Promise.resolve({ id: MediaId.make(`media_01m9d3xr80f8dr5gymwqvafe6${part}`), url: "" })
    )
    const images = { known: [], upload: (part: number) => () => sent(part), remove: vi.fn() }
    const { host, button } = await render({ images, onSave })

    const pickers = host.querySelectorAll<HTMLInputElement>("input[type=file]")
    await userEvent.upload(pickers[1]!, new File(["png"], "chart.png", { type: "image/png" }))
    await expect.poll(() => button("Save").disabled).toBe(false)
    await userEvent.click(button("Save"))

    assert.deepStrictEqual(
      [sent.mock.calls, onSave.mock.calls],
      [
        [[1]],
        [[{
          kind: "thread",
          parts: [
            { text: "First." },
            { text: "Second.", media: ["media_01m9d3xr80f8dr5gymwqvafe61"] },
            { text: "Third." }
          ]
        }]]
      ]
    )
  })

  it("over the limit: the count says by how much", async () => {
    const { host } = await render({ kind: "post", draft: { kind: "post", text: "x".repeat(290) } })

    assert.isTrue(host.textContent?.includes("10 over"))
  })

  it("Escape cancels", async () => {
    const onCancel = vi.fn()
    await render({ onCancel })

    await userEvent.keyboard("{Escape}")

    assert.strictEqual(onCancel.mock.calls.length, 1)
  })
})
