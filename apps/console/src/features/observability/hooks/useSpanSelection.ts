/**
 * The selected span of a trace, kept in the URL, and keyboard movement through the visible spans.
 * @stability unstable
 * @since 0.0.1
 */
import { useRouter, useRouterState } from "@tanstack/react-router"
import type { KeyboardEvent } from "react"

import type { Signal } from "../model/signal.ts"

/**
 * Replace the span in the URL without adding every selection to browser history.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useSpanSelection() {
  const router = useRouter()
  const location = useRouterState({ select: (state) => state.location.href })
  const url = new URL(location, window.location.origin)
  const selected = url.searchParams.get("span")

  function select(row: Signal) {
    url.searchParams.set("span", String(row.span ?? row.id))
    router.history.replace(url.pathname + "?" + url.searchParams)
  }

  return { selected, select }
}

/**
 * Navigate the visible order so collapsed children never receive focus.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export function moveSpan(event: KeyboardEvent<HTMLButtonElement>, { spans, index, sort, count, folds, setFolds }: {
  spans: ReadonlyArray<Signal>
  index: number
  sort: boolean
  count: number
  folds: ReadonlySet<unknown>
  setFolds: (next: ReadonlySet<unknown>) => void
}) {
  const row = spans[index]
  const key = event.key
  if (!row || !["ArrowUp", "ArrowDown", "Home", "End", "ArrowLeft", "ArrowRight"].includes(key)) return

  event.preventDefault()

  if (key === "ArrowLeft" || key === "ArrowRight") {
    if (sort) return
    if (count > 0 && (key === "ArrowRight") === folds.has(row.span)) {
      const next = new Set(folds)
      if (key === "ArrowLeft") next.add(row.span)
      else next.delete(row.span)
      setFolds(next)
      return
    }
  }

  const target = {
    ArrowLeft: row.parent ? spans.findIndex((item) => item.span === row.parent) : -1,
    ArrowRight: count ? index + 1 : -1,
    ArrowDown: index + 1,
    ArrowUp: index - 1,
    Home: 0,
    End: spans.length - 1
  }[key]
  const button = event.currentTarget.closest("section")?.querySelector<HTMLButtonElement>(
    "[data-span-index=\"" + target + "\"]"
  )

  button?.focus()
  button?.click()
}
