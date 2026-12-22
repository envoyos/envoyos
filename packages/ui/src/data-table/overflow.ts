/**
 * Which sides of a DataTable's scroller hide columns, so it can fade those edges.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { type RefObject, useEffect, useState } from "react"

/**
 * Which edges of a scroller hide content.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface OverflowEdges {
  readonly start: boolean
  readonly end: boolean
}

/**
 * Tracks whether the scroller hides columns past its start or end edge, as it scrolls and resizes.
 *
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useOverflowEdges(scroller: RefObject<HTMLElement | null>): OverflowEdges {
  const [edges, setEdges] = useState<OverflowEdges>({ start: false, end: false })

  useEffect(() => {
    const element = scroller.current
    if (!element) {
      return undefined
    }
    const measure = () => {
      const start = element.scrollLeft > 1
      const end = element.scrollLeft + element.clientWidth < element.scrollWidth - 1
      setEdges((current) => (current.start === start && current.end === end ? current : { start, end }))
    }
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    // The table itself widens when columns are shown again.
    if (element.firstElementChild) {
      observer.observe(element.firstElementChild)
    }
    element.addEventListener("scroll", measure, { passive: true })

    return () => {
      observer.disconnect()
      element.removeEventListener("scroll", measure)
    }
  }, [scroller])

  return edges
}
