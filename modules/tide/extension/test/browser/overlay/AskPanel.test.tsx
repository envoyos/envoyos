import { assert, it } from "@effect/vitest"
import type { AccountId, ConversationId, XPostId } from "@envoyos/tide-domain/Ids"
import { act, createElement } from "react"
import { createRoot } from "react-dom/client"
import { Actions } from "../../../src/overlay/Actions.tsx"
import { AskPanel } from "../../../src/overlay/AskPanel.tsx"
import type { Reply, Turn, View } from "../../../src/shared/Overlay.ts"
import { DEFAULT_SETTINGS } from "../../../src/shared/Settings.ts"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

const id = "account_01m9d3xr80f8dr5gymwqvafe69" as AccountId
const postId = "42" as XPostId
const view: View = {
  accounts: [{ id, handle: "sam", colour: "#112233" }],
  viewer: id,
  posts: [{ postId, open: { accountId: id, angle: "A new angle" }, posted: null }],
  people: []
}

it("marks only a matching post and opens its Ask panel until Escape", async () => {
  const host = document.body.appendChild(document.createElement("div"))
  const root = createRoot(host)
  const controller = new AbortController()
  const close = () => root.render(null)
  const onOpen = (selected: XPostId) =>
    root.render(createElement(AskPanel, { postId: selected, view, close, signal: controller.signal }))
  const settings = DEFAULT_SETTINGS.overlay
  try {
    await act(async () =>
      root.render(
        <>
          {createElement(Actions, { postId, view, settings, onOpen })}
          {createElement(Actions, { postId: "43" as XPostId, view, settings, onOpen })}
        </>
      )
    )
    const dots = host.querySelectorAll<HTMLButtonElement>("[data-slot=post-dot] button")
    assert.deepStrictEqual([...dots].map((dot) => dot.ariaLabel), ["tide suggests answering for @sam: A new angle"])
    await act(async () => dots[0]!.click())
    assert.strictEqual(host.querySelector("aside")?.ariaLabel, "Ask tide")
    const picker = host.querySelector<HTMLButtonElement>("[aria-label='Ask as @sam']")!
    await act(async () => picker.click())
    assert.strictEqual(picker.ariaExpanded, "true")
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }))
    })
    assert.strictEqual(picker.ariaExpanded, "false")
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }))
    })
    assert.isNull(host.querySelector("aside"))
  } finally {
    act(() => root.unmount())
    host.remove()
  }
})

it("shows a partial answer as it streams, then the angle returned by the extension port", async () => {
  const previous = globalThis.chrome
  const host = document.body.appendChild(document.createElement("div"))
  const root = createRoot(host)
  const turns: Array<Turn> = []
  const messages = new EventTarget()
  const deliver = (reply: Reply) => {
    messages.dispatchEvent(new CustomEvent("reply", { detail: reply }))
  }
  Object.assign(globalThis, {
    chrome: {
      runtime: {
        connect: () => ({
          onDisconnect: { addListener: () => undefined },
          onMessage: {
            addListener: (f: (reply: Reply) => void) =>
              messages.addEventListener("reply", (event) => f((event as CustomEvent<Reply>).detail))
          },
          postMessage: (turn: Turn) => turns.push(turn),
          disconnect: () => undefined
        })
      }
    }
  })
  try {
    await act(async () =>
      root.render(
        createElement(AskPanel, { postId, view, close: () => root.render(null), signal: new AbortController().signal })
      )
    )
    await act(async () =>
      [...host.querySelectorAll("button")].find((b) => b.textContent === "Suggest two replies")!.click()
    )
    assert.deepStrictEqual(turns, [{
      account: id,
      postId,
      conversationId: null,
      message: "Suggest two ways to answer this post."
    }])
    await act(async () => {
      deliver({ type: "started", id: "conversation_01m9d3xr80f8dr5gymwqvafe69" as ConversationId })
      deliver({ type: "text", delta: "Try this" })
    })
    assert.include(host.innerText, "Try this")
    await act(async () => {
      deliver({ type: "text", delta: " angle." })
      deliver({ type: "angles", angles: [{ id: "angle:1", kind: "reply", text: "The second option.", why: "Short." }] })
      deliver({ type: "done" })
    })
    assert.include(host.innerText, "Try this angle.")
    assert.include(host.querySelector("[data-slot=angle-card]")!.textContent, "The second option.")
  } finally {
    act(() => root.unmount())
    Object.assign(globalThis, { chrome: previous })
    host.remove()
  }
})
