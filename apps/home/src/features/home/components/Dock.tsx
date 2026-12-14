/**
 * Refract just the wallpaper beneath the dock. The displacement map only changes on resize.
 * @stability unstable
 * @since 0.0.1
 */
import { useEffect, useId, useRef, useState } from "react"

import { DesktopIcon } from "./DesktopIcon.tsx"

interface Shortcut {
  id: string
  name: string
  src?: string | undefined
  href?: string
  action?: () => void
}

function refraction(width: number, height: number, radius: number) {
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext("2d")
  if (!context) return ""

  const map = context.createImageData(width, height)

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dx = x - Math.max(radius, Math.min(width - radius, x))
      const dy = y - Math.max(radius, Math.min(height - radius, y))
      const distance = Math.hypot(dx, dy)
      const bend = 120 * Math.max(0, 1 - (radius - distance) / 12) ** 2 / (distance || 1)
      const index = (y * width + x) * 4

      map.data[index] = 128 - dx * bend
      map.data[index + 1] = 128 - dy * bend
      map.data[index + 3] = 255
    }
  }
  context.putImageData(map, 0, 0)

  return canvas.toDataURL()
}

function Lens({ wallpaper }: { wallpaper: string }) {
  const id = useId()
  const surface = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState("")

  useEffect(() => {
    const node = surface.current
    if (!node) return
    const observer = new ResizeObserver(() => {
      const radius = parseFloat(getComputedStyle(node).borderTopLeftRadius)
      setMap(refraction(node.clientWidth, node.clientHeight, radius))
    })

    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  return (
    <div ref={surface} className="dock-lens" aria-hidden="true">
      {map && (
        <svg width="0" height="0" className="absolute">
          <filter id={id} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
            <feGaussianBlur stdDeviation="2" edgeMode="duplicate" result="soft" />
            <feImage href={map} width="100%" height="100%" preserveAspectRatio="none" result="rim" />
            <feDisplacementMap in="soft" in2="rim" scale="32" xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </svg>
      )}
      <div className="absolute inset-0 overflow-hidden" style={{ filter: map ? "url(#" + id + ")" : "blur(6px)" }}>
        <img
          alt=""
          src={wallpaper}
          className="absolute left-1/2 h-dvh w-screen max-w-none -translate-x-1/2 object-cover"
        />
      </div>
    </div>
  )
}

/** @internal */
export function Dock({ windows, items, style, wallpaper, magnify, active }: {
  windows: boolean
  items: Array<Shortcut>
  style: "light" | "dark" | "color"
  wallpaper: string
  magnify: boolean
  active: string
}) {
  const [hover, setHover] = useState(-1)

  return (
    <nav className="desk-dock" aria-label="Dock" onPointerLeave={() => setHover(-1)}>
      <Lens wallpaper={wallpaper} />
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
            <DesktopIcon id={id} name={name} src={src} style={style} />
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
    </nav>
  )
}
