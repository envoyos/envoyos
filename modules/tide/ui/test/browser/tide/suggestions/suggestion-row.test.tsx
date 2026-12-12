import { afterEach, assert, describe, it } from "@effect/vitest"
import type { PostCard } from "@envoyos/tide-domain/library/PostCard"
import type { Suggestion } from "@envoyos/tide-domain/suggestions/Suggestion"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"

import { SuggestionRow } from "../../../../src/tide/suggestions/suggestion-row.tsx"
import { ACCOUNT, postCardOf, suggestionOf } from "../../../fixtures/suggestions.ts"

// React flushes renders inside `act` only when told it runs under a test
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

const roots: Array<Root> = []
afterEach(() => act(() => roots.splice(0).forEach((root) => root.unmount())))

const NO_ACTIONS = {}

const render = async (suggestion: Suggestion, target: PostCard | null = null) => {
  const host = document.body.appendChild(document.createElement("div"))
  const root = createRoot(host)
  roots.push(root)
  await act(async () =>
    root.render(<SuggestionRow suggestion={suggestion} account={ACCOUNT} target={target} actions={NO_ACTIONS} />)
  )
  return host.querySelector("[data-slot=suggestion-row]")!.textContent ?? ""
}

describe("SuggestionRow", () => {
  it("shows the reason once between the source post and reply idea", async () => {
    const text = await render(
      suggestionOf({
        kind: "reply",
        why: "Compare failures.",
        draft: { kind: "reply", angle: "Ask what broke first." },
        targetPostId: null
      }),
      postCardOf("101", "Retries hid our bugs for a year.")
    )

    assert.deepStrictEqual(
      text.match(/Retries hid our bugs for a year\.|Compare failures\.|Angle|Ask what broke first\./g),
      [
        "Retries hid our bugs for a year.",
        "Compare failures.",
        "Ask what broke first."
      ]
    )
  })

  it("draws a thread's parts on the rail, folded past two", async () => {
    const text = await render(suggestionOf({
      kind: "thread",
      draft: { kind: "thread", parts: [{ text: "One." }, { text: "Two." }, { text: "Three." }] }
    }))

    assert.deepStrictEqual(
      [text.includes("One."), text.includes("Two."), text.includes("Three."), text.includes("Show 1 more post")],
      [true, true, false, true]
    )
  })

  it("draws a video idea's hook and numbered beats", async () => {
    await render(suggestionOf({
      kind: "videoIdea",
      draft: { kind: "videoIdea", hook: "Retries lie.", beats: ["Show the log", "Show the fix"] }
    }))

    assert.deepStrictEqual(
      [...document.querySelectorAll("[data-slot=suggestion-row] ol li")].map((item) => item.textContent),
      ["Show the log", "Show the fix"]
    )
  })

  it("draws a visual's brief and caption", async () => {
    const text = await render(suggestionOf({
      kind: "visual",
      draft: { kind: "visual", brief: "A bar chart of retries", caption: "Fewer retries." }
    }))

    assert.deepStrictEqual([text.includes("A bar chart of retries"), text.includes("Fewer retries.")], [true, true])
  })

  it("draws an article's title and headings", async () => {
    await render(suggestionOf({
      kind: "article",
      draft: { kind: "article", title: "Typed errors", parts: [{ heading: "Why", text: "Because." }] }
    }))

    assert.deepStrictEqual(
      [...document.querySelectorAll("[data-slot=suggestion-row] p, [data-slot=suggestion-row] h4")]
        .map((element) => element.textContent)
        .filter((words) => words === "Typed errors" || words === "Why"),
      ["Typed errors", "Why"]
    )
  })
})
