/**
 * Twilight at the station.
 * @stability unstable
 * @since 0.0.1
 */
import { useEffect, useRef } from "react"

const valley = {
  width: 1672,
  height: 941,
  lamps: [[1616, 554], [1482, 587], [1203, 597], [1390, 601]],
  water: [[603, 589, 310, 33], [430, 636, 237, 31], [680, 688, 170, 19]]
} as const
const portrait = {
  width: 911,
  height: 1726,
  lamps: [[884, 1060], [776, 1082], [713, 1098]],
  water: [[314, 1011, 160, 18], [200, 1045, 165, 47], [373, 1098, 98, 14]]
} as const

/**
 * Coordinates are in painting pixels so the lights stay anchored when the viewport crops.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Lake({ paused }: { readonly paused: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const elapsed = useRef(0)

  useEffect(() => {
    const surface = canvas.current!
    const context = surface.getContext("2d")
    if (!context || paused) return

    const reduced = matchMedia("(prefers-reduced-motion: reduce)")
    const narrow = matchMedia("(max-aspect-ratio: 1/1)")
    let frame = 0
    let last = 0

    function resize() {
      const scene = narrow.matches ? portrait : valley
      surface.width = scene.width
      surface.height = scene.height
    }

    const draw = (now: number) => {
      frame = requestAnimationFrame(draw)
      if (now - last < 33) return
      elapsed.current += Math.min(64, now - last) / 1000
      last = now

      const t = elapsed.current
      const scene = narrow.matches ? portrait : valley
      const { width, height } = scene
      context.clearRect(0, 0, width, height)

      const glow = (x: number, y: number, radius: number, alpha: number) => {
        const light = context.createRadialGradient(x, y, 0, x, y, radius)
        light.addColorStop(0, "#ffed9b")
        light.addColorStop(1, "#ffae4200")
        context.globalAlpha = alpha
        context.fillStyle = light
        context.fillRect(x - radius, y - radius, 2 * radius, 2 * radius)
      }

      for (const [x, y] of scene.lamps) glow(x, y, 48, 0.27 + 0.11 * Math.sin(t * 2 + x))

      context.fillStyle = "#fff1cb"
      for (const [x, y, w, h] of scene.water) {
        for (let i = 0; i < 34; i++) {
          const wave = Math.sin(t * 1.6 + i * 4.2)
          context.globalAlpha = 0.24 * (1 + wave)
          context.fillRect(x + w * (i * 0.618 % 1) + wave * 6, y + h * (i * 0.39 % 1), 4 + i % 12, 1.5)
        }
      }

      context.strokeStyle = "#242744"
      context.lineWidth = 1.6
      for (let i = 0; i < 5; i++) {
        const x = (t * 29) % (width + 540) - 30 - i * 28
        const y = height * 0.4 + Math.sin(i * 1.8) * 11 + Math.sin(t + i) * 4
        const wing = Math.sin(t * 5 + i) * 4
        context.globalAlpha = 0.72
        context.beginPath()
        context.moveTo(x - 7, y - wing)
        context.quadraticCurveTo(x - 2, y - 2, x, y + 1)
        context.quadraticCurveTo(x + 2, y - 2, x + 7, y - wing)
        context.stroke()
      }

      for (let i = 0; i < 32; i++) {
        const phase = t * (0.65 + i % 4 * 0.14) + i * 7
        const x = width * (0.04 + (i * 0.613 % 1) * 0.54) + Math.sin(phase * 0.52) * 24
        const y = height * (0.77 + (i * 0.313 % 1) * 0.22) + Math.cos(phase) * 9
        const intensity = Math.max(0, Math.sin(phase))
        glow(x, y, 10, intensity * 0.7)
        context.globalAlpha = intensity
        context.fillStyle = "#fff6a6"
        context.fillRect(x - 1, y - 1, 2.5, 2.5)
      }

      for (let i = 0; i < 19; i++) {
        const depth = 0.5 + i % 4 * 0.25
        const fall = (t * 0.058 * depth + i * 0.618) % 1
        const x = width * (fall * 0.54 + (i * 0.43 % 1) * 0.38 - 0.19) + Math.sin(t * 1.4 + i) * 27
        const y = height * (fall * 1.08 - 0.04) + Math.cos(t + i) * 12
        context.globalAlpha = 0.78 * depth
        context.fillStyle = i % 3 === 0 ? "#ffdc98" : "#ffccd7"
        context.beginPath()
        context.ellipse(x, y, 5 * depth, 0.5 + 2 * Math.abs(Math.cos(t * 2 + i)), t * 1.1 + i, 0, Math.PI * 2)
        context.fill()
      }
    }

    function sync() {
      cancelAnimationFrame(frame)
      resize()
      if (!document.hidden && !reduced.matches) frame = requestAnimationFrame(draw)
    }

    sync()
    reduced.addEventListener("change", sync)
    narrow.addEventListener("change", sync)
    document.addEventListener("visibilitychange", sync)

    return () => {
      cancelAnimationFrame(frame)
      reduced.removeEventListener("change", sync)
      narrow.removeEventListener("change", sync)
      document.removeEventListener("visibilitychange", sync)
    }
  }, [paused])

  return (
    <div className="lake" aria-hidden="true">
      <canvas ref={canvas} />
    </div>
  )
}
