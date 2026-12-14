/**
 * Desktop shortcuts and dock magnification.
 * @stability unstable
 * @since 0.0.1
 */
import { Glass } from "@envoyos/glass-ui"
import { useEffect, useRef } from "react"

import { DesktopIcon } from "./DesktopIcon.tsx"
import { CalendarIcon } from "./Widgets.tsx"

interface Shortcut {
  id: string
  name: string
  src?: string | undefined
  href?: string
  action?: () => void
}

/** @internal */
export function Dock({ windows, items, style, magnify, active }: {
  windows: boolean
  items: Array<Shortcut>
  style: "light" | "dark" | "color"
  magnify: boolean
  active: ReadonlyArray<string>
}) {
  const dock = useRef<HTMLElement>(null)

  useEffect(() => {
    const tray = dock.current
    if (!magnify || !tray) return

    const slots = () => Array.from(tray.querySelectorAll<HTMLElement>(".dock-slot"))
    const motion = window.matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)")
    let frame = 0

    function reset() {
      cancelAnimationFrame(frame)
      tray?.style.removeProperty("--stretch")
      tray?.style.removeProperty("--shift")

      for (const slot of slots()) {
        slot.style.removeProperty("--magnification")
        slot.style.removeProperty("--lift")
        slot.style.removeProperty("--shift")
      }
    }

    function track(event: PointerEvent) {
      if (event.pointerType !== "mouse" || !motion.matches || !tray) return

      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const bounds = tray.getBoundingClientRect()
        const cursor = event.clientX - bounds.left
        const buttons = slots()
        if (!buttons.length) return

        const pitch = buttons[0].offsetWidth
        const reach = Math.min(pitch * 0.85, bounds.left - 6)
        if (reach <= 0) return reset()

        // Sample the two edges of each resting slot. The cursor stays fixed while
        // its neighbors share the same moving boundary, even at the ends.
        const shift = (x: number) => reach * Math.tanh((x - cursor) / (pitch * 1.38))
        const left = shift(0)
        const right = shift(bounds.width)
        const positions = buttons.map((slot) => slot.offsetLeft)

        tray.style.setProperty("--stretch", String(1 + (right - left) / bounds.width))
        tray.style.setProperty("--shift", (left + right) / 2 + "px")

        buttons.forEach((slot, index) => {
          const start = shift(positions[index])
          const end = shift(positions[index] + pitch)

          slot.style.setProperty("--shift", (start + end) / 2 + "px")
          slot.style.setProperty("--lift", end - start + "px")
          slot.style.setProperty("--magnification", String(1 + 1.3 * (end - start) / pitch))
        })
      })
    }

    tray.addEventListener("pointermove", track)
    tray.addEventListener("pointerleave", reset)
    window.addEventListener("resize", reset)
    motion.addEventListener("change", reset)

    return () => {
      reset()
      tray.removeEventListener("pointermove", track)
      tray.removeEventListener("pointerleave", reset)
      window.removeEventListener("resize", reset)
      motion.removeEventListener("change", reset)
    }
  }, [magnify, items.length])

  return (
    <nav ref={dock} className="desk-dock" aria-label="Dock">
      <Glass
        aria-hidden="true"
        className="dock-lens"
        style={{ position: "absolute", inset: 0, borderRadius: "calc(var(--icon) * 0.51)" }}
        radius={24}
        bevel={8}
        blur={16}
        tint="rgba(222,233,255,.19)"
      />
      {items.map(({ id, name, href, action, src }, i) => {
        const props = {
          className: "dock-slot",
          "aria-label": name,
          "data-panel": name,
          "data-active": !href && active.includes(id),
          "data-divider": i === items.length - 2
        }

        const content = (
          <>
            <span className="dock-art">
              {id === "calendar" && !href
                ? <CalendarIcon />
                : <DesktopIcon id={id} name={name} src={src} style={style} />}
            </span>
            <span className="dock-tip" aria-hidden>
              <span>{name}</span>
            </span>
          </>
        )

        return href
          ? (
            <a
              key={"app:" + id}
              {...props}
              href={href}
              onClick={(event) => {
                if (!windows || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return

                event.preventDefault()
                window.open(href, "_blank", "popup,noopener,noreferrer,width=1180,height=820")
              }}
            >
              {content}
            </a>
          )
          : <button key={"panel:" + id} {...props} onClick={action}>{content}</button>
      })}
    </nav>
  )
}
