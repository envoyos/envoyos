import { assert, it } from "@effect/vitest"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { Check } from "../../../src/overlay/Check.tsx"
import type { Message } from "../../../src/shared/Messages.ts"
import home from "../../fixtures/x/home.html?raw"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

it("reads and sends the public draft only when Check is pressed, then shows the notes", async () => {
  const page = document.body.appendChild(document.createElement("div"))
  page.innerHTML = home
  const editor = page.querySelector<HTMLElement>("#composer [contenteditable]")!
  const button = page.querySelector("#composer button")!
  const host = page.appendChild(document.createElement("div"))
  const root = createRoot(host)
  const sent: Array<Message> = []
  const reads: Array<string> = []
  const text = editor.innerText
  Object.defineProperty(editor, "innerText", {
    get: () => {
      reads.push(text)
      return text
    }
  })
  const previous = globalThis.chrome
  const account = "account_01m9d3xr80f8dr5gymwqvafe69"
  Object.assign(globalThis, {
    chrome: {
      runtime: {
        sendMessage: async (message: Message) => {
          sent.push(message)
          return message.type === "overlayRead"
            ? { viewer: account }
            : { notes: [{ issue: "Too long", suggestion: "Trim it.", line: null }] }
        }
      }
    }
  })
  try {
    await act(async () => root.render(<Check button={button} />))
    assert.deepStrictEqual(reads, [])
    assert.deepStrictEqual(sent, [])
    await act(async () => host.querySelector("button")!.click())
    assert.deepStrictEqual(reads, ["My own draft"])
    assert.deepStrictEqual(sent.filter((m) => m.type === "askCheck"), [{
      type: "askCheck",
      account,
      text: "My own draft"
    }])
    assert.strictEqual(host.querySelector("li")?.innerText.replace(/\s/g, ""), "ToolongTrimit.")
  } finally {
    Object.assign(globalThis, { chrome: previous })
    act(() => root.unmount())
    page.remove()
  }
})
