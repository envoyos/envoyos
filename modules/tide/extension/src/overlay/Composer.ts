import type { Angle } from "@envoyos/tide-domain/ask/Angles"
import type { XPostId } from "@envoyos/tide-domain/Ids"
import { isPrivatePage } from "@envoyos/tide-x/Pages"
import { allowed, articleOf, X } from "./Selectors.ts"

const waitForNew = (selector: string, existing: Set<Element>, signal: AbortSignal): Promise<HTMLElement | null> =>
  new Promise((resolve) => {
    const finish = (element: HTMLElement | null) => {
      observer.disconnect()
      clearTimeout(timer)
      signal.removeEventListener("abort", cancel)
      resolve(element)
    }
    const cancel = () => finish(null)
    const search = () => {
      if (signal.aborted || isPrivatePage(location.pathname)) return cancel()
      const found = [...document.querySelectorAll<HTMLElement>(selector)].find((element) =>
        allowed(element) && !existing.has(element)
      )
      if (found) finish(found)
    }
    const observer = new MutationObserver(search)
    const timer = setTimeout(cancel, 3000)
    signal.addEventListener("abort", cancel)
    observer.observe(document.body, { childList: true, subtree: true })
    search()
  })

// Never read the editor to verify an insertion. A native insert reports whether the editor accepted the command.
const insert = (editor: HTMLElement, text: string) => {
  if (!allowed(editor)) return false
  editor.focus()
  if (document.activeElement !== editor) return false
  const before = new InputEvent("beforeinput", { bubbles: true, cancelable: true, inputType: "insertText", data: text })
  if (!editor.dispatchEvent(before) || !allowed(editor) || document.activeElement !== editor) return false
  return document.execCommand("insertText", false, text)
}

/** Use can only open a composer or copy text. It never submits or replaces an existing draft. */
export const fill = async (postId: XPostId, angle: Angle, signal: AbortSignal) => {
  const article = articleOf(postId)
  if (article && !signal.aborted && (angle.kind === "reply" || angle.kind === "quote")) {
    const trigger = article.querySelector<HTMLElement>(angle.kind === "quote" ? X.repost : X.reply)
    if (trigger && allowed(trigger) && !trigger.closest(X.submit)) {
      const editors = new Set(document.querySelectorAll(X.editor))
      const menu = new Set(document.querySelectorAll(X.quote))
      trigger.click()
      if (angle.kind === "quote") {
        const quote = await waitForNew(X.quote, menu, signal)
        if (quote && allowed(quote) && !quote.closest(X.submit)) quote.click()
        else return copy(angle, signal)
      }
      const editor = await waitForNew(X.editor, editors, signal)
      if (editor && !signal.aborted && insert(editor, angle.text)) return "Draft filled. Review it in X before posting."
    }
  }
  return copy(angle, signal)
}

const copy = async (angle: Angle, signal: AbortSignal) => {
  if (signal.aborted || isPrivatePage(location.pathname)) return null
  try {
    await navigator.clipboard.writeText(angle.parts?.join("\n\n") ?? angle.text)
    return "Copied. Paste into X and review before posting."
  } catch {
    return "Select and copy the text here, then paste it into X."
  }
}
