"use client"

import { type ComponentPropsWithoutRef, useEffect, useId, useRef, useState } from "react"

import { pane } from "./internal/optics.ts"

/**
 * Radius, blur and bevel are in CSS pixels. Pass a solid fallback for reduced transparency.
 * @category models
 * @since 0.0.1
 * @stability unstable
 */
export interface GlassProps extends ComponentPropsWithoutRef<"div"> {
  radius?: number
  blur?: number
  bevel?: number
  tint?: string
  fallback?: string
}

/**
 * A glass surface with an accessible DOM foreground. The decorative filter never samples user data in JavaScript.
 * @category components
 * @since 0.0.1
 * @stability unstable
 */
export function Glass(
  {
    radius = 26,
    blur = 12,
    bevel = 9,
    tint = "rgba(255,255,255,.15)",
    fallback = "#394256",
    children,
    style,
    ...props
  }: GlassProps
) {
  const id = useId()
  const ref = useRef<HTMLDivElement>(null)
  const [texture, setTexture] = useState<ReturnType<typeof pane>>()
  const [solid, setSolid] = useState(false)

  useEffect(() => {
    const node = ref.current
    if (!node) return
    const media = window.matchMedia("(prefers-reduced-transparency: reduce), (forced-colors: active)")
    let frame = 0
    function refresh() {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const width = node?.offsetWidth
        const height = node?.offsetHeight
        const opaque = media.matches || !CSS.supports("backdrop-filter", "blur(1px)")
        setSolid(opaque)
        setTexture(!opaque && width && height && bevel > 0 ? pane(width, height, radius, bevel) : undefined)
      })
    }
    const observer = new ResizeObserver(refresh)
    observer.observe(node)
    media.addEventListener("change", refresh)

    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      media.removeEventListener("change", refresh)
    }
  }, [radius, bevel])

  const base = "saturate(155%) blur(" + Math.max(0, blur) + "px)"
  const filter = texture && CSS.supports("backdrop-filter", "url(#lens)") ? base + " url(#" + id + ")" : base
  return (
    <div {...props} ref={ref} style={{ position: "relative", isolation: "isolate", borderRadius: radius, ...style }}>
      {texture && (
        <svg aria-hidden="true" width="0" height="0" style={{ position: "absolute" }}>
          <filter id={id} colorInterpolationFilters="sRGB" x="0" y="0" width="100%" height="100%">
            <feImage href={texture.map} preserveAspectRatio="none" width="100%" height="100%" result="lens" />
            <feDisplacementMap
              in="SourceGraphic"
              in2="lens"
              xChannelSelector="R"
              yChannelSelector="G"
              scale={texture.displacement}
            />
          </filter>
        </svg>
      )}
      <div
        aria-hidden="true"
        style={{
          pointerEvents: "none",
          position: "absolute",
          inset: 0,
          zIndex: -1,
          borderRadius: "inherit",
          backdropFilter: solid ? "none" : filter,
          backgroundColor: solid ? fallback : tint,
          backgroundImage: texture ? "url(" + texture.light + ")" : undefined,
          backgroundSize: "100% 100%",
          boxShadow: "inset 0 1px 1px #ffffff80,inset 0 -1px 1px #ffffff47,inset 0 0 0 1px #ffffff26,0 4px 22px #0002"
        }}
      />
      {children}
    </div>
  )
}
