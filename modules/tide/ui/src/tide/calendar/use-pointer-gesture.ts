// Adapted from calendarcn (src/hooks/use-pointer-gesture.ts), MIT License, Copyright (c) 2026 Victor Nogueira.
// https://github.com/vmnog/calendarcn

import { type PointerEvent as ReactPointerEvent, type RefObject, useCallback, useEffect, useRef } from "react"

/** Where a press-to-drag gesture started. */
export interface GestureStart {
  readonly clientX: number
  readonly clientY: number
  readonly pointerId: number
  readonly pointerType: string
  readonly element: HTMLElement
}

/** How long (ms) a finger rests before a touch drag starts. */
const LONG_PRESS_MS = 300

/** How far (px) a finger may move during the long press; further, and the page scrolls instead. */
const LONG_PRESS_TOLERANCE_PX = 8

/** How long (ms) after a touch gesture its follow-up mousedown, click and context menu are swallowed. */
const TOUCH_FOLLOW_UP_MS = 400

interface TouchPress {
  readonly pointerId: number
  readonly startX: number
  readonly startY: number
  lastX: number
  lastY: number
  readonly element: HTMLElement
  /** Touch events keep targeting this node even after it leaves the DOM mid-drag. */
  readonly touchTarget: EventTarget
  active: boolean
  previousTouchAction: string
  timer: ReturnType<typeof setTimeout> | null
}

const swallowNext = (type: "click" | "mousedown", windowMs: number) => {
  const stop = () => {
    window.removeEventListener(type, swallow, true)
    clearTimeout(timer)
  }
  function swallow(event: Event) {
    event.preventDefault()
    event.stopPropagation()
    stop()
  }
  window.addEventListener(type, swallow, true)
  const timer = setTimeout(stop, windowMs)
}

/**
 * Swallows the click the browser sends right after a drag: the pressed element was swapped for a ghost, so that click
 * would land on the grid and read as a click on empty space.
 */
export const suppressNextClick = (pointerType: string) =>
  swallowNext("click", pointerType === "touch" ? TOUCH_FOLLOW_UP_MS : 0)

const blockContextMenu = (event: Event) => {
  event.preventDefault()
  event.stopPropagation()
}

const noop = () => undefined

/**
 * Turns pointerdowns into press-to-drag gestures: at once for mouse and pen, after a long press for touch, so a finger
 * that moves first still scrolls. While a touch gesture runs the pressed element gets `touch-action: none`, and page
 * scrolling and the context menu are blocked.
 */
export function usePointerGesture(containerRef: RefObject<HTMLElement | null>) {
  const press = useRef<TouchPress | null>(null)
  const onMove = useRef<((event: PointerEvent) => void) | null>(null)
  const onEnd = useRef<((event: PointerEvent) => void) | null>(null)

  // A no-op, non-passive touchmove listener keeps touch moves cancelable, so a long press that became a drag can stop
  // the page from scrolling.
  useEffect(() => {
    const container = containerRef.current
    if (!container) return undefined
    container.addEventListener("touchmove", noop, { passive: false })
    return () => container.removeEventListener("touchmove", noop)
  }, [containerRef])

  const blockTouchMove = useCallback((event: Event) => {
    if (press.current?.active && event.cancelable) event.preventDefault()
  }, [])

  const finish = useCallback(() => {
    const current = press.current
    if (!current) return
    press.current = null
    if (current.timer !== null) clearTimeout(current.timer)
    if (onMove.current) window.removeEventListener("pointermove", onMove.current)
    if (onEnd.current) {
      window.removeEventListener("pointerup", onEnd.current)
      window.removeEventListener("pointercancel", onEnd.current)
    }
    current.touchTarget.removeEventListener("touchmove", blockTouchMove)
    if (!current.active) return

    current.element.style.touchAction = current.previousTouchAction
    swallowNext("mousedown", TOUCH_FOLLOW_UP_MS)
    suppressNextClick("touch")
    setTimeout(() => window.removeEventListener("contextmenu", blockContextMenu, true), TOUCH_FOLLOW_UP_MS)
  }, [blockTouchMove])

  useEffect(() => {
    onMove.current = (event) => {
      const current = press.current
      if (!current || event.pointerId !== current.pointerId) return
      current.lastX = event.clientX
      current.lastY = event.clientY
      if (current.active) return
      if (Math.hypot(event.clientX - current.startX, event.clientY - current.startY) > LONG_PRESS_TOLERANCE_PX) {
        finish()
      }
    }
    onEnd.current = (event) => {
      if (press.current && event.pointerId === press.current.pointerId) finish()
    }
  }, [finish])

  useEffect(() => finish, [finish])

  return useCallback(
    (event: ReactPointerEvent<HTMLElement>, onStart: (start: GestureStart) => void) => {
      if (!event.isPrimary || event.button !== 0) return
      const element = event.currentTarget
      if (event.pointerType !== "touch") {
        onStart({
          clientX: event.clientX,
          clientY: event.clientY,
          pointerId: event.pointerId,
          pointerType: event.pointerType,
          element
        })
        return
      }

      finish()
      const current: TouchPress = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        lastX: event.clientX,
        lastY: event.clientY,
        element,
        touchTarget: event.target,
        active: false,
        previousTouchAction: "",
        timer: null
      }
      press.current = current
      current.touchTarget.addEventListener("touchmove", blockTouchMove, { passive: false })
      if (onMove.current) window.addEventListener("pointermove", onMove.current)
      if (onEnd.current) {
        window.addEventListener("pointerup", onEnd.current)
        window.addEventListener("pointercancel", onEnd.current)
      }
      current.timer = setTimeout(() => {
        current.timer = null
        current.active = true
        current.previousTouchAction = element.style.touchAction
        element.style.touchAction = "none"
        window.addEventListener("contextmenu", blockContextMenu, true)
        onStart({
          clientX: current.lastX,
          clientY: current.lastY,
          pointerId: current.pointerId,
          pointerType: "touch",
          element
        })
      }, LONG_PRESS_MS)
    },
    [finish, blockTouchMove]
  )
}
