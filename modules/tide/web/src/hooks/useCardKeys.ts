import { type Hotkey, useHotkeys } from "@tanstack/react-hotkeys"
import { useReducedMotion } from "motion/react"
import { type RefObject, useEffect, useMemo, useRef } from "react"

const CARD = "[data-card]"

/** A single key of a list of cards: `next` and `previous` move focus; any other action presses that `data-action`. */
export interface CardKey {
  readonly key: Hotkey
  readonly action: string
  readonly label: string
}

/**
 * A list's single-key shortcuts, outside text fields, over its `[data-card]` elements: `next` and `previous` focus the
 * next and previous card (scrolled into view), and every other key presses the `[data-action]` of its action on the
 * card in focus. When the focused card leaves the list, focus moves to the card that took its place, so the keyboard
 * never drops back to the top of the page.
 */
export function useCardKeys(list: RefObject<HTMLElement | null>, keys: ReadonlyArray<CardKey>) {
  const reduced = useReducedMotion() ?? false
  const last = useRef<{ readonly card: HTMLElement; readonly index: number } | null>(null)

  const hotkeys = useMemo(() => {
    const cards = () => [...(list.current?.querySelectorAll<HTMLElement>(CARD) ?? [])]
    const focused = () =>
      document.activeElement instanceof HTMLElement ? document.activeElement.closest<HTMLElement>(CARD) : null

    const focusAt = (index: number) => {
      const card = cards()[index]
      if (card === undefined) return
      card.focus({ preventScroll: true })
      card.scrollIntoView({ block: "nearest", behavior: reduced ? "instant" : "smooth" })
    }
    const step = (by: 1 | -1) => {
      const all = cards()
      const current = focused()
      const index = current === null ? -1 : all.indexOf(current)
      focusAt(index === -1 ? (by === 1 ? 0 : all.length - 1) : Math.min(all.length - 1, Math.max(0, index + by)))
    }
    const press = (action: string) => focused()?.querySelector<HTMLElement>(`[data-action="${action}"]`)?.click()

    const run = (action: string) => {
      if (action === "next") return step(1)
      if (action === "previous") return step(-1)
      return press(action)
    }
    return keys.map((entry) => ({
      hotkey: entry.key,
      callback: () => run(entry.action),
      options: { meta: { name: entry.label } }
    }))
  }, [keys, list, reduced])
  useHotkeys(hotkeys)

  // Remember which card holds focus; once it has collapsed out of the list, focus the one now in its place.
  useEffect(() => {
    const element = list.current
    if (element === null) return undefined
    const remember = (event: FocusEvent) => {
      const card = event.target instanceof HTMLElement ? event.target.closest<HTMLElement>(CARD) : null
      if (card !== null) last.current = { card, index: [...element.querySelectorAll(CARD)].indexOf(card) }
    }
    const observer = new MutationObserver(() => {
      const left = last.current
      if (left === null || left.card.isConnected) return
      last.current = null
      if (document.activeElement !== document.body && document.activeElement !== null) return
      const all = element.querySelectorAll<HTMLElement>(CARD)
      all[Math.min(left.index, all.length - 1)]?.focus({ preventScroll: true })
    })
    element.addEventListener("focusin", remember)
    observer.observe(element, { childList: true, subtree: true })
    return () => {
      element.removeEventListener("focusin", remember)
      observer.disconnect()
    }
  }, [list])
}
