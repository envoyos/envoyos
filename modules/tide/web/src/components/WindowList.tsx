import { cn } from "@envoyos/tide-ui/lib/cn"
import { useWindowVirtualizer } from "@tanstack/react-virtual"
import { type ReactNode, useLayoutEffect, useMemo, useRef, useState } from "react"

/** Where an element starts on the page, measured again whenever the page's height changes above or around it. */
function usePageTop<E extends HTMLElement>() {
  const ref = useRef<E>(null)
  const [top, setTop] = useState(0)
  useLayoutEffect(() => {
    const measure = () => {
      if (ref.current !== null) setTop(ref.current.getBoundingClientRect().top + window.scrollY)
    }
    measure()
    // On the next frame, so the move it makes isn't reported back to the same observation.
    let frame = 0
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(measure)
    })
    observer.observe(document.body)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [])
  return [ref, top] as const
}

function Row({
  index,
  offset,
  measure,
  children
}: {
  readonly index: number
  readonly offset: number
  readonly measure: (element: HTMLElement | null) => void
  readonly children: ReactNode
}) {
  const place = useMemo(() => ({ transform: `translateY(${offset}px)` }), [offset])
  return (
    <li data-index={index} ref={measure} className="absolute inset-x-0 top-0" style={place}>
      {children}
    </li>
  )
}

/**
 * A long list in the page's own scroll: only the items near the screen are mounted, each measured once it renders,
 * so items of any height (posts with media, sessions with many rows) keep their place. Screen readers meet it as a
 * list of its items.
 */
export function WindowList<A>({
  items,
  keyOf,
  estimate,
  gap = 12,
  render,
  label,
  className
}: {
  readonly items: ReadonlyArray<A>
  readonly keyOf: (item: A) => string
  /** A first guess at an item's height in pixels, before it's measured. */
  readonly estimate: number
  readonly gap?: number
  readonly render: (item: A, index: number) => ReactNode
  /** Names the list for screen readers. */
  readonly label?: string
  readonly className?: string
}) {
  const [ref, top] = usePageTop<HTMLUListElement>()
  // TanStack Virtual returns fresh functions each render by design; the list reads them per render.
  // oxlint-disable-next-line react/incompatible-library
  const virtualizer = useWindowVirtualizer({
    count: items.length,
    estimateSize: () => estimate,
    overscan: 6,
    gap,
    scrollMargin: top,
    getItemKey: (index) => keyOf(items[index]!)
  })
  const total = virtualizer.getTotalSize()
  const size = useMemo(() => ({ height: total }), [total])

  return (
    <ul ref={ref} aria-label={label} className={cn("relative w-full", className)} style={size}>
      {virtualizer.getVirtualItems().map((item) => (
        <Row
          key={item.key}
          index={item.index}
          offset={item.start - virtualizer.options.scrollMargin}
          measure={virtualizer.measureElement}
        >
          {render(items[item.index]!, item.index)}
        </Row>
      ))}
    </ul>
  )
}
