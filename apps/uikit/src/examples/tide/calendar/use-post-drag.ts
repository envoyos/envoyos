// Adapted from calendarcn (src/hooks/use-event-drag.ts), MIT License, Copyright (c) 2026 Victor Nogueira.
// https://github.com/vmnog/calendarcn
//
// Changes for tide: posts are instants (no duration, no resize); a drag can start in the tray and can end on it; the
// floating copy follows the pointer through motion values instead of React state, so a move re-renders only when the
// snapped time changes; Escape cancels and the copy springs home; the quiet hours resist (`resist`), the copy and its
// target held back together.

import { animate, type MotionValue, useMotionValue, useReducedMotion } from "motion/react"
import { type PointerEvent as ReactPointerEvent, type RefObject, useCallback, useEffect, useRef, useState } from "react"

import { spring } from "@envoyos/ui/lib/motion"
import { atMinutes, snapToGrid } from "./layout.ts"
import { suppressNextClick, usePointerGesture } from "./use-pointer-gesture.ts"

/** What is dragged: a block on the grid, or a draft from the tray. */
export interface DragItem {
  readonly id: string
  readonly accountId: string
  readonly text: string
  readonly original: boolean
  readonly origin: "grid" | "tray"
  /** Its time on the calendar's clock; none for a draft. */
  readonly start: Date | null
}

export type DropTarget =
  | { readonly kind: "grid"; readonly start: Date }
  | { readonly kind: "tray" }
  | { readonly kind: "none" }

export interface DragState {
  readonly item: DragItem
  readonly target: DropTarget
  /** False until the pointer has moved past the threshold: a press that never moves is a click. */
  readonly dragging: boolean
  /** Cancelled: the floating copy is springing back to where it came from. */
  readonly returning: boolean
}

interface Options {
  /** The day columns, inside the vertical scroller. */
  readonly columnsRef: RefObject<HTMLElement | null>
  readonly scrollRef: RefObject<HTMLElement | null>
  readonly trayRef: RefObject<HTMLElement | null>
  readonly days: ReadonlyArray<Date>
  readonly hourHeight: number
  readonly snapMinutes: number
  readonly dayStartHour: number
  readonly dayEndHour: number
  /** Days `onNavigate` moves when the pointer is held at a side edge. */
  readonly edgeDays: number
  readonly onDrop: (item: DragItem, target: Exclude<DropTarget, { kind: "none" }>) => void
  readonly onOpen: (item: DragItem) => void
  readonly onNavigate: (days: number) => void
  readonly onPickUp: () => void
  /** Where a post dragged to a time (minutes since midnight) is held: the quiet hours resist. */
  readonly resist?: (minutes: number) => number
}

const THRESHOLD_PX = 4
const EDGE_ZONE_PX = 40
const EDGE_DELAY_MS = 500
const EDGE_REPEAT_MS = 800
const SCROLL_ZONE_PX = 60
const SCROLL_MAX_SPEED = 12
/** How far (px) above or below the grid the pointer still aims at its first or last slot. */
const EDGE_SLACK_PX = 32
/** Where the pointer holds a draft picked up from the tray, from the copy's top left. */
const TRAY_GRIP = { x: 12, y: 10 } as const

interface Session {
  readonly item: DragItem
  readonly pointerId: number
  readonly pointerType: string
  readonly startX: number
  readonly startY: number
  readonly offsetX: number
  readonly offsetY: number
  dragging: boolean
  lastX: number
  lastY: number
  target: DropTarget
}

const sameTarget = (a: DropTarget, b: DropTarget) =>
  a.kind === b.kind && (a.kind !== "grid" || a.start.getTime() === (b as typeof a).start.getTime())

const inside = (rect: DOMRect | undefined, x: number, y: number, slack = 0) =>
  rect !== undefined && x >= rect.left && x <= rect.right && y >= rect.top - slack && y <= rect.bottom + slack

/** A drop target, and how far (px, down) the quiet hours hold the copy back from the pointer. */
interface Aim {
  readonly target: DropTarget
  readonly shift: number
}

const NOWHERE: Aim = { target: { kind: "none" }, shift: 0 }

export function usePostDrag(options: Options): {
  readonly drag: DragState | null
  readonly x: MotionValue<number>
  readonly y: MotionValue<number>
  readonly startDrag: (event: ReactPointerEvent<HTMLElement>, item: DragItem) => void
} {
  const [drag, setDrag] = useState<DragState | null>(null)
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const reduced = useReducedMotion()
  const startGesture = usePointerGesture(options.scrollRef)

  // The handlers live on window for the whole gesture: they read the latest options through a ref
  const latest = useRef(options)
  useEffect(() => {
    latest.current = options
  })

  const session = useRef<Session | null>(null)
  const edge = useRef<{ direction: number; timer: ReturnType<typeof setTimeout> } | null>(null)
  const scroll = useRef<{ speed: number; frame: number | null }>({ speed: 0, frame: null })
  const handlers = useRef<
    { move: (event: PointerEvent) => void; up: (event: PointerEvent) => void; key: (event: KeyboardEvent) => void }
  >(null)

  const stopEdge = useCallback(() => {
    if (edge.current) clearTimeout(edge.current.timer)
    edge.current = null
  }, [])

  const stopScroll = useCallback(() => {
    if (scroll.current.frame !== null) cancelAnimationFrame(scroll.current.frame)
    scroll.current = { speed: 0, frame: null }
  }, [])

  const detach = useCallback(() => {
    const current = handlers.current
    if (current) {
      window.removeEventListener("pointermove", current.move)
      window.removeEventListener("pointerup", current.up)
      window.removeEventListener("pointercancel", current.up)
      window.removeEventListener("keydown", current.key, true)
    }
    stopEdge()
    stopScroll()
  }, [stopEdge, stopScroll])

  /** The drop target under the pointer, the grid's time snapped to `snapMinutes`, held back by `resist`. */
  const aimAt = useCallback((current: Session, clientX: number, clientY: number): Aim => {
    const { columnsRef, dayEndHour, dayStartHour, days, hourHeight, resist, scrollRef, snapMinutes, trayRef } =
      latest.current
    if (current.item.origin === "grid" && inside(trayRef.current?.getBoundingClientRect(), clientX, clientY)) {
      return { target: { kind: "tray" }, shift: 0 }
    }
    const columns = columnsRef.current?.getBoundingClientRect()
    const viewport = scrollRef.current?.getBoundingClientRect()
    if (!columns || !viewport || !inside(viewport, clientX, clientY, EDGE_SLACK_PX) || clientX < columns.left) {
      return NOWHERE
    }

    const top = clientY - columns.top - current.offsetY
    const raw = dayStartHour * 60 + (top / hourHeight) * 60
    const held = resist ? resist(raw) : raw
    const minutes = Math.max(dayStartHour * 60, Math.min(snapToGrid(held, snapMinutes), dayEndHour * 60 - snapMinutes))
    const width = columns.width / days.length
    const index = Math.max(0, Math.min(days.length - 1, Math.floor((clientX - columns.left) / width)))
    return {
      target: { kind: "grid", start: atMinutes(days[index]!, minutes) },
      shift: ((held - raw) / 60) * hourHeight
    }
  }, [])

  const retarget = useCallback(() => {
    const current = session.current
    if (!current) return
    const { target } = aimAt(current, current.lastX, current.lastY)
    if (sameTarget(target, current.target)) return
    current.target = target
    setDrag({ item: current.item, target, dragging: true, returning: false })
  }, [aimAt])

  const scrollLoop = useCallback(() => {
    if (scroll.current.frame !== null) return
    const tick = () => {
      const container = latest.current.scrollRef.current
      if (!container || scroll.current.speed === 0) {
        scroll.current.frame = null
        return
      }
      container.scrollTop += scroll.current.speed
      retarget()
      scroll.current.frame = requestAnimationFrame(tick)
    }
    scroll.current.frame = requestAnimationFrame(tick)
  }, [retarget])

  const holdEdge = useCallback((direction: number) => {
    if (edge.current?.direction === direction) return
    stopEdge()
    const fire = () => {
      latest.current.onNavigate(direction)
      edge.current = { direction, timer: setTimeout(fire, EDGE_REPEAT_MS) }
    }
    edge.current = { direction, timer: setTimeout(fire, EDGE_DELAY_MS) }
  }, [stopEdge])

  /** Ends a drag that drops nothing: the copy springs back to where it came from, then disappears. */
  const returnHome = useCallback((current: Session) => {
    const { columnsRef, trayRef } = latest.current
    const selector = current.item.origin === "grid" ?
      `[data-post-id="${CSS.escape(current.item.id)}"]` :
      `[data-draft-id="${CSS.escape(current.item.id)}"]`
    const home = (current.item.origin === "grid" ? columnsRef : trayRef).current?.querySelector(selector)
      ?.getBoundingClientRect()
    if (!home || reduced) {
      setDrag(null)
      return
    }
    setDrag({ item: current.item, target: { kind: "none" }, dragging: true, returning: true })
    void Promise.all([animate(x, home.left, spring.snappy), animate(y, home.top, spring.snappy)]).then(() =>
      setDrag((state) => state?.returning ? null : state)
    )
  }, [reduced, x, y])

  const cancel = useCallback(() => {
    const current = session.current
    if (!current) return
    detach()
    session.current = null
    if (current.dragging) {
      suppressNextClick(current.pointerType)
      returnHome(current)
    } else {
      setDrag(null)
    }
  }, [detach, returnHome])

  useEffect(() => {
    handlers.current = {
      move: (event) => {
        const current = session.current
        if (!current || event.pointerId !== current.pointerId) return
        current.lastX = event.clientX
        current.lastY = event.clientY
        if (
          !current.dragging &&
          Math.abs(event.clientX - current.startX) < THRESHOLD_PX &&
          Math.abs(event.clientY - current.startY) < THRESHOLD_PX
        ) return
        const pickedUp = !current.dragging
        if (pickedUp) {
          current.dragging = true
          latest.current.onPickUp()
        }

        const { shift, target } = aimAt(current, event.clientX, event.clientY)
        x.set(event.clientX - current.offsetX)
        y.set(event.clientY - current.offsetY + shift)
        if (pickedUp || !sameTarget(target, current.target)) {
          current.target = target
          setDrag({ item: current.item, target, dragging: true, returning: false })
        }

        // The tray's panel lies over the grid's right edge: over it, a post neither pages nor scrolls
        const columns = latest.current.columnsRef.current?.getBoundingClientRect()
        const viewport = latest.current.scrollRef.current?.getBoundingClientRect()
        if (!columns || !viewport || target.kind === "tray" || !inside(viewport, event.clientX, event.clientY)) {
          stopEdge()
          stopScroll()
          return
        }
        const fromLeft = event.clientX - columns.left
        if (fromLeft >= 0 && fromLeft < EDGE_ZONE_PX) holdEdge(-latest.current.edgeDays)
        else if (fromLeft > columns.width - EDGE_ZONE_PX) holdEdge(latest.current.edgeDays)
        else stopEdge()

        const fromTop = event.clientY - viewport.top
        const fromBottom = viewport.bottom - event.clientY
        if (fromTop < SCROLL_ZONE_PX) scroll.current.speed = -SCROLL_MAX_SPEED * (1 - fromTop / SCROLL_ZONE_PX)
        else if (fromBottom < SCROLL_ZONE_PX) {
          scroll.current.speed = SCROLL_MAX_SPEED * (1 - fromBottom / SCROLL_ZONE_PX)
        } else scroll.current.speed = 0
        if (scroll.current.speed !== 0) scrollLoop()
      },
      up: (event) => {
        const current = session.current
        if (!current || event.pointerId !== current.pointerId) return
        detach()
        session.current = null
        if (event.type === "pointercancel") {
          setDrag(null)
          return
        }
        if (!current.dragging) {
          setDrag(null)
          if (current.item.origin === "grid") latest.current.onOpen(current.item)
          return
        }
        suppressNextClick(current.pointerType)
        const { item, target } = current
        const unchanged = target.kind === "grid" && item.start?.getTime() === target.start.getTime()
        if (target.kind === "none" || unchanged) {
          returnHome(current)
          return
        }
        setDrag(null)
        latest.current.onDrop(item, target)
      },
      key: (event) => {
        if (event.key !== "Escape" || !session.current) return
        event.preventDefault()
        event.stopPropagation()
        cancel()
      }
    }
  })

  useEffect(() => detach, [detach])

  const startDrag = useCallback((event: ReactPointerEvent<HTMLElement>, item: DragItem) => {
    event.stopPropagation()
    startGesture(event, (start) => {
      const rect = start.element.getBoundingClientRect()
      const offsetX = item.origin === "grid" ? start.clientX - rect.left : TRAY_GRIP.x
      const offsetY = item.origin === "grid" ? start.clientY - rect.top : TRAY_GRIP.y
      session.current = {
        item,
        pointerId: start.pointerId,
        pointerType: start.pointerType,
        startX: start.clientX,
        startY: start.clientY,
        offsetX,
        offsetY,
        dragging: false,
        lastX: start.clientX,
        lastY: start.clientY,
        target: { kind: "none" }
      }
      x.set(start.clientX - offsetX)
      y.set(start.clientY - offsetY)
      setDrag({ item, target: { kind: "none" }, dragging: false, returning: false })

      const current = handlers.current
      if (!current) return
      window.addEventListener("pointermove", current.move)
      window.addEventListener("pointerup", current.up)
      window.addEventListener("pointercancel", current.up)
      window.addEventListener("keydown", current.key, true)
    })
  }, [startGesture, x, y])

  return { drag, x, y, startDrag }
}
