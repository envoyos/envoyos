/**
 * The DataTable's virtual scroll: which rows to render, the spacer heights around them and how to bring a row into
 * view, with phone cards in a narrow table.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { useVirtualizer } from "@tanstack/react-virtual"
import { type RefObject, useCallback, useEffect, useState } from "react"

const ROW_HEIGHT = 44

/** A phone card's first guess before it is measured: title plus four label lines. */
const CARD_HEIGHT = 168
const CARD_BREAKPOINT = 640

/**
 * Renders a window of `rows` when `virtual` is set, and every row otherwise. `reveal(index)` scrolls a row into view
 * either way. `measure` goes on each rendered row's `ref` in a virtual table.
 *
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useVirtualRows<Row>({ root, scroller, rows, virtual }: {
  readonly root: RefObject<HTMLElement | null>
  readonly scroller: RefObject<HTMLDivElement | null>
  readonly rows: ReadonlyArray<Row>
  readonly virtual: boolean
}) {
  // A wide window can still contain a narrow table inside a dialog or inspector.
  const [compact, setCompact] = useState(false)

  useEffect(() => {
    const element = root.current
    if (!virtual || !element) return

    const observer = new ResizeObserver(([entry]) => {
      if (entry) setCompact(entry.contentRect.width < CARD_BREAKPOINT)
    })
    observer.observe(element)

    return () => observer.disconnect()
  }, [root, virtual])

  // TanStack Virtual returns fresh functions each render by design; the table reads them per render.
  // oxlint-disable-next-line react/incompatible-library
  const virtualizer = useVirtualizer({
    count: virtual ? rows.length : 0,
    getScrollElement: () => scroller.current,
    estimateSize: () => compact ? CARD_HEIGHT : ROW_HEIGHT,
    overscan: 8
  })

  useEffect(() => {
    if (virtual) virtualizer.measure()
  }, [compact, virtual, virtualizer])

  const items = virtualizer.getVirtualItems()
  const padTop = items[0]?.start ?? 0
  const padBottom = virtual ? virtualizer.getTotalSize() - (items.at(-1)?.end ?? 0) : 0
  const rendered = virtual
    ? items.flatMap((item) => {
      const row = rows[item.index]

      return row ? [{ row, index: item.index }] : []
    })
    : rows.map((row, index) => ({ row, index }))

  const reveal = useCallback(
    (index: number) => {
      if (virtual) {
        virtualizer.scrollToIndex(index, { align: "auto" })

        return
      }

      scroller.current
        ?.querySelector(`[data-row-index="${index}"]`)
        ?.scrollIntoView({ block: "nearest" })
    },
    [scroller, virtual, virtualizer]
  )

  return { rendered, padTop, padBottom, reveal, measure: virtual ? virtualizer.measureElement : undefined }
}
