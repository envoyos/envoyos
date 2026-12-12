import { afterEach, assert, beforeEach, describe, it, vi } from "@effect/vitest"
import type { XPostId } from "@envoyos/tide-domain/Ids"
import { fill } from "../../../src/overlay/Composer.ts"
import home from "../../fixtures/x/home.html?raw"
import reply from "../../fixtures/x/reply.html?raw"

const page = document.createElement("div")
beforeEach(() => {
  page.innerHTML = home
  document.body.append(page)
})
afterEach(() => page.remove())

describe("Use", () => {
  it("copies the angle if X refuses the insertion", async () => {
    const copied = vi.spyOn(navigator.clipboard, "writeText")
    try {
      page.querySelector("[data-testid='reply']")!.addEventListener("click", () => {
        page.insertAdjacentHTML("beforeend", reply)
        page.querySelector("[role=dialog] [contenteditable]")!.addEventListener(
          "beforeinput",
          (event) => event.preventDefault()
        )
      })
      await fill(
        "42" as XPostId,
        { kind: "reply", id: "a", text: "Copy me.", why: "An example" },
        new AbortController().signal
      )
      assert.deepStrictEqual(copied.mock.calls, [["Copy me."]])
      assert.strictEqual(page.querySelector("[role=dialog] [contenteditable]")!.textContent, "")
    } finally {
      copied.mockRestore()
    }
  })

  it.each(["reply", "quote"] as const)(
    "fills a new %s, leaving the existing draft and all submit buttons alone",
    async (kind) => {
      const controller = new AbortController()
      const submitted: Array<string> = []
      const open = () => page.insertAdjacentHTML("beforeend", reply)
      page.addEventListener("click", (event) => {
        const target = event.target
        if (!(target instanceof HTMLElement)) return
        if (target.dataset.testid === "tweetButton" || target.dataset.testid === "tweetButtonInline") {
          submitted.push(target.innerText)
        }
      }, { signal: controller.signal })
      page.querySelector("[data-testid='reply']")!.addEventListener("click", open)
      page.querySelector("[data-testid='retweet']")!.addEventListener("click", () => {
        const quote = page.appendChild(document.createElement("button"))
        quote.dataset.testid = "quoteTweet"
        quote.addEventListener("click", open)
      })

      await fill(
        "42" as XPostId,
        { kind, id: "a", text: "Here is one way.", why: "An example" },
        controller.signal
      )
      controller.abort()

      assert.deepStrictEqual(
        [...page.querySelectorAll<HTMLElement>("[contenteditable]")].map((editor) => editor.innerText),
        ["My own draft", "Private", "Here is one way."]
      )
      assert.deepStrictEqual(submitted, [])
    }
  )
})
