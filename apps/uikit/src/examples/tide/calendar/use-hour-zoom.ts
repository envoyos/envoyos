import { type RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"

import { clampZoom, zoomedScroll } from "./layout.ts"

/** How much a wheel notch (100px of `deltaY`) zooms: about 12%. */
const WHEEL_RATE = 0.00125

const distance = (touches: TouchList) =>
  Math.hypot(touches[0]!.clientX - touches[1]!.clientX, touches[0]!.clientY - touches[1]!.clientY)

/**
 * The hour's height, zoomed from `fit` (the height that fits the screen) by a pinch, a ⌘ or Ctrl wheel (a trackpad's
 * pinch arrives as one) or `zoomBy`. The time under the fingers or the pointer stays where it is. Zoom changes land
 * once a frame; `attached` says the scroller is on screen. `pinching` is true while two fingers are down, so a swipe can tell itself from a pinch.
 */
export function useHourZoom(scrollRef: RefObject<HTMLElement | null>, fit: number, attached: boolean) {
  const [zoom, setZoom] = useState(1)
  const hourHeight = Math.round(fit * zoom)

  const latest = useRef({ zoom, hourHeight, fit })
  useLayoutEffect(() => {
    latest.current = { zoom, hourHeight, fit }
  })
  const pinching = useRef(false)
  const frame = useRef<{ id: number; zoom: number; anchor: number } | null>(null)
  const scrollTo = useRef<number | null>(null)

  /** Zooms to `next` (a factor of `fit`), keeping the time at `anchor` px from the scroller's top in place. */
  const zoomTo = useCallback((next: number, anchor: number) => {
    const pending = frame.current
    if (pending) {
      pending.zoom = next
      pending.anchor = anchor
      return
    }
    const id = requestAnimationFrame(() => {
      const { zoom: target, anchor: at } = frame.current!
      frame.current = null
      const scroller = scrollRef.current
      const current = latest.current
      const zoomed = clampZoom(target)
      const height = Math.round(current.fit * zoomed)
      if (!scroller || height === current.hourHeight) return
      scrollTo.current = zoomedScroll(scroller.scrollTop, at, current.hourHeight, height)
      setZoom(zoomed)
    })
    frame.current = { id, zoom: next, anchor }
  }, [scrollRef])

  // The new height is laid out before the scroll moves, so the anchor never jumps for a frame
  useLayoutEffect(() => {
    const scroller = scrollRef.current
    if (scrollTo.current === null || !scroller) return
    scroller.scrollTop = scrollTo.current
    scrollTo.current = null
  })

  useEffect(() => () => {
    if (frame.current) cancelAnimationFrame(frame.current.id)
  }, [])

  const zoomBy = useCallback((factor: number, anchor?: number) => {
    const scroller = scrollRef.current
    const base = frame.current?.zoom ?? latest.current.zoom
    zoomTo(base * factor, anchor ?? (scroller ? scroller.clientHeight / 2 : 0))
  }, [scrollRef, zoomTo])

  useEffect(() => {
    const scroller = scrollRef.current
    if (!attached || !scroller) return undefined
    let start: { distance: number; zoom: number } | null = null

    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return
      event.preventDefault()
      const base = frame.current?.zoom ?? latest.current.zoom
      zoomTo(base * Math.exp(-event.deltaY * WHEEL_RATE), event.clientY - scroller.getBoundingClientRect().top)
    }
    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length !== 2) return
      pinching.current = true
      start = { distance: distance(event.touches), zoom: latest.current.zoom }
    }
    const onTouchMove = (event: TouchEvent) => {
      if (!start || event.touches.length !== 2) return
      if (event.cancelable) event.preventDefault()
      const middle = (event.touches[0]!.clientY + event.touches[1]!.clientY) / 2
      zoomTo(start.zoom * (distance(event.touches) / start.distance), middle - scroller.getBoundingClientRect().top)
    }
    const onTouchEnd = (event: TouchEvent) => {
      if (event.touches.length >= 2) return
      start = null
      // Let the swipe that ends with this touch see the pinch first
      requestAnimationFrame(() => (pinching.current = false))
    }

    scroller.addEventListener("wheel", onWheel, { passive: false })
    scroller.addEventListener("touchstart", onTouchStart, { passive: true })
    scroller.addEventListener("touchmove", onTouchMove, { passive: false })
    scroller.addEventListener("touchend", onTouchEnd)
    scroller.addEventListener("touchcancel", onTouchEnd)
    return () => {
      scroller.removeEventListener("wheel", onWheel)
      scroller.removeEventListener("touchstart", onTouchStart)
      scroller.removeEventListener("touchmove", onTouchMove)
      scroller.removeEventListener("touchend", onTouchEnd)
      scroller.removeEventListener("touchcancel", onTouchEnd)
    }
  }, [attached, scrollRef, zoomTo])

  return { hourHeight, zoomBy, pinching }
}
