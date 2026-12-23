// @vitest-environment happy-dom
/**
 * Tests that quick capture keeps the owner's text through a failed send and retries under the same key.
 */
import { assert, it } from "@effect/vitest"
import { act, createElement } from "react"
import { createRoot } from "react-dom/client"

import { CapturePrompt } from "../../src/features/capture/components/CapturePrompt.tsx"

Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true)
// The error summary animates its height, and happy-dom rejects a cancelled Web Animation's `finished` promise, which the
// animation library leaves unhandled. Reduced motion skips the animation unless an earlier file in the worker already
// read the preference, so the test also observes each running animation's end.
Reflect.get(window, "happyDOM").settings.device.prefersReducedMotion = "reduce"

const observeAnimations = (root: Element) => {
  for (const node of [root, ...root.querySelectorAll("*")]) {
    for (const animation of node.getAnimations()) animation.finished.catch(() => undefined)
  }
}

const type = (field: HTMLTextAreaElement, text: string) => {
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, text)
  field.dispatchEvent(new Event("input", { bubbles: true }))
}

it("keeps the text after a failed send and retries it under the same key", async () => {
  sessionStorage.clear()
  const sent: Array<{ text: string; key: string }> = []
  const answers = [false, true]
  const element = document.createElement("div")
  document.body.append(element)
  const root = createRoot(element)

  await act(async () => {
    root.render(createElement(CapturePrompt, {
      app: "Notes",
      title: "New note",
      onBack: () => {},
      onSend: (text, key) => {
        sent.push({ text, key })
        return Promise.resolve(answers.shift() ?? false)
      }
    }))
  })

  const field = element.querySelector("textarea")!
  const form = element.querySelector("form")!
  await act(async () => type(field, "Call the bank"))
  await act(async () => form.requestSubmit())
  observeAnimations(element)

  assert.strictEqual(field.value, "Call the bank")
  assert.include(element.textContent, "Couldn’t send to Notes.")

  await act(async () => form.requestSubmit())
  observeAnimations(element)

  assert.deepStrictEqual(sent.map((one) => one.text), ["Call the bank", "Call the bank"])
  assert.strictEqual(sent[0]!.key, sent[1]!.key)
  assert.isNull(sessionStorage.getItem("home.capture.draft"))

  await act(async () => root.unmount())
  element.remove()
})
