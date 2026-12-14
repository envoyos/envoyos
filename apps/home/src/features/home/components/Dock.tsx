/**
 * Desktop shortcuts and dock magnification.
 * @stability unstable
 * @since 0.0.1
 */
import { Glass } from "@envoyos/glass-ui"
import { useState } from "react"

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
  active: string
}) {
  const [hover, setHover] = useState(-1)

  return (
    <Glass
      style={{ position: "absolute" }}
      role="navigation"
      radius={30}
      bevel={12}
      blur={7}
      tint="rgba(240,244,255,.21)"
      className="desk-dock"
      aria-label="Dock"
      onPointerLeave={() => setHover(-1)}
    >
      {items.map(({ id, name, href, action, src }, i) => {
        const distance = !magnify || hover < 0 ? Infinity : Math.abs(hover - i)
        const scale = distance === 0 ? 1.37 : distance === 1 ? 1.13 : 1
        const props = {
          className: "dock-slot",
          "aria-label": name,
          "data-active": !href && active === id,
          "data-divider": i === items.length - 2,
          onPointerEnter: (event: React.PointerEvent) => {
            if (magnify && event.pointerType === "mouse") setHover(i)
          }
        }
        const content = (
          <span
            className="dock-art"
            style={{
              transform: "translateX(" +
                (Math.sign(i - hover) * (distance === 1 ? 22 : magnify && hover >= 0 ? 25 : 0)) +
                "%) scale(" + scale + ")"
            }}
          >
            {id === "calendar" && !href
              ? <CalendarIcon />
              : <DesktopIcon id={id} name={name} src={src} style={style} />}
            <span className="dock-tip">{name}</span>
          </span>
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
    </Glass>
  )
}
