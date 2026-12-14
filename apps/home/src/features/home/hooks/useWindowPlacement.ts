/**
 * Constrain pointer gestures to the desktop, with a snap preview at its edges.
 * @stability unstable
 * @since 0.0.1
 */
import { useHomeScope } from "@envoyos/react-host/Preferences"
import { Option } from "effect"
import { type PointerEvent, useLayoutEffect, useRef, useState } from "react"

import {
  type Bounds,
  decodePlacement,
  dragBounds,
  frameBounds,
  type WindowLayout,
  type WorkArea
} from "../model/windowBounds.ts"

interface Grip {
  edge: string
  x: number
  y: number
  start: Bounds
  pointer: number
  rect: DOMRect
}

/** @internal */
export function useWindowPlacement(id: string, preview: boolean) {
  const stage = useRef<HTMLDivElement>(null)
  const grip = useRef<Grip | null>(null)
  const [area, setArea] = useState<WorkArea>({ width: 0, height: 0 })
  const [draft, setDraft] = useState<{ box: Bounds; target: WindowLayout } | undefined>()
  const key = "home.window.v1." + useHomeScope() + "." + id
  const [placement, setPlacement] = useState(() => {
    try {
      const value = (preview ? sessionStorage : localStorage).getItem(key)
      return value ? Option.getOrUndefined(decodePlacement(value)) : undefined
    } catch {
      // The desktop remains usable when the browser blocks storage.
      return undefined
    }
  })
  const layout = draft ? "free" : placement?.layout ?? "free"
  const bounds = draft?.box ?? frameBounds(area, id, layout, placement?.normal)
  const snap = draft && draft.target !== "free" ? frameBounds(area, id, draft.target) : undefined

  useLayoutEffect(() => {
    const node = stage.current!
    const measure = () => {
      setArea({ width: node.clientWidth, height: node.clientHeight })
    }

    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  function arrange(next: WindowLayout, normal: Bounds | undefined = placement?.normal) {
    const updated = normal ? { layout: next, normal } : { layout: next }
    setPlacement(updated)

    try {
      const storage = preview ? sessionStorage : localStorage
      storage.setItem(key, JSON.stringify(updated))
    } catch {
      // A full quota only prevents restoring the placement on the next launch.
    }
  }

  function start(event: PointerEvent<HTMLElement>, edge: string) {
    if (event.button !== 0 || !event.isPrimary || !matchMedia("(min-width: 40rem)").matches) return

    event.preventDefault()
    event.currentTarget.closest<HTMLElement>("[role=dialog]")?.focus({ preventScroll: true })
    event.currentTarget.setPointerCapture(event.pointerId)

    const rect = stage.current!.getBoundingClientRect()
    let start = frameBounds(area, id, "free", placement?.normal)
    if (layout !== "free") {
      // Keep the title bar under the pointer while dragging a tiled window out.
      const x = event.clientX - rect.left
      start = { ...start, left: x - (x - bounds.left) * start.width / bounds.width, top: bounds.top }
    }

    grip.current = { edge, x: event.clientX, y: event.clientY, start, pointer: event.pointerId, rect }
  }

  function cancel() {
    if (!grip.current) return
    grip.current = null
    setDraft(undefined)
  }

  function update(event: PointerEvent<HTMLElement>, finished: boolean) {
    const held = grip.current
    if (!held || held.pointer !== event.pointerId) return

    const dx = event.clientX - held.x
    const dy = event.clientY - held.y
    if (!draft && Math.abs(dx) + Math.abs(dy) < 3) return

    let target: WindowLayout = "free"
    if (held.edge === "move") {
      if (event.clientX <= held.rect.left + 10) target = "left"
      else if (event.clientX >= held.rect.right - 10) target = "right"
      else if (event.clientY <= held.rect.top + 6) target = "maximized"
    }

    const box = dragBounds(area, held.start, held.edge, dx, dy)
    if (!finished) return setDraft({ box, target })

    cancel()
    arrange(target, target === "free" ? box : placement?.normal)
  }

  function reset() {
    arrange("free", frameBounds(area, id, "free"))
  }

  return {
    stage,
    layout,
    bounds,
    snap,
    arrange,
    reset,
    start,
    cancel,
    update,
    adjust: (edge: string, x: number, y: number) => arrange("free", dragBounds(area, bounds, edge, x, y))
  }
}
