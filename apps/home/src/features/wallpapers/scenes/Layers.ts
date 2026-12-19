/**
 * Scene layers paint in normalized rectangles in a 1600 by 900 landscape.
 * @stability unstable
 * @since 0.0.1
 */
import type { Scene } from "@envoyos/protocol/WallpaperScene"

type Layer = Scene["layers"][number]
type Context = CanvasRenderingContext2D

const turn = Math.PI * 2

function fraction(n: number) {
  return n - Math.floor(n)
}

// Stable particle paths keep scrubbing and reduced-motion posters reproducible.
function seed(index: number) {
  return fraction(Math.sin(index * 771.5 + 9) * 4713.23)
}

function glow(context: Context, x: number, y: number, radius: number, color: string) {
  const light = context.createRadialGradient(x, y, 0, x, y, radius)

  light.addColorStop(0, color)
  light.addColorStop(1, color + "00")
  context.fillStyle = light
  context.fillRect(x - radius, y - radius, radius * 2, radius * 2)
}

/** @internal */
export function paintHills(color: string) {
  const landscape = document.createElement("canvas")
  landscape.width = 1600
  landscape.height = 900

  const context = landscape.getContext("2d")!
  const sky = context.createLinearGradient(0, 0, 0, 640)

  sky.addColorStop(0, "#35366b")
  sky.addColorStop(0.44, color)
  sky.addColorStop(0.86, "#ffb996")
  sky.addColorStop(1, "#fff4a8")
  context.fillStyle = sky
  context.fillRect(0, 0, 1600, 900)
  glow(context, 947, 440, 340, "#ffbf8e")
  context.fillStyle = "#fff8c9"
  context.beginPath()
  context.arc(947, 440, 83, 0, turn)
  context.fill()

  for (let i = 0; i < 145; i++) {
    const y = seed(i + 79) * 340
    context.globalAlpha = (1 - y / 340) * 0.85
    const diameter = seed(i + 23) * 2 + 0.5
    context.fillRect(seed(i) * 1600, y, diameter, diameter)
  }

  context.globalAlpha = 1

  for (const [index, fill] of ["#db858e", "#a26388", "#724877", "#443566", "#24224a"].entries()) {
    context.fillStyle = fill
    context.beginPath()
    context.moveTo(0, 900)

    for (let x = 0; x <= 1600; x += 4) {
      const crest = Math.sin(x / 164 + index * 3) * 39 + Math.sin(x / 46 + index * 4) * 8
      const y = 449 + index * 45 + crest - Math.abs(x - 947) * 0.16 - seed(x + index) * 6
      context.lineTo(x, y)

      if (index === 4) {
        const height = 4 + seed(x) * 48
        context.lineTo(x - 7, y)
        context.lineTo(x, y - height)
        context.lineTo(x + 7, y)
      }
    }

    context.lineTo(1600, 900)
    context.fill()
  }

  return landscape
}

function particles(
  context: Context,
  kind: "snow" | "rain" | "fireflies",
  time: number,
  color: string,
  width: number,
  height: number
) {
  const count = kind === "rain" ? 240 : kind === "snow" ? 140 : 52
  const alpha = context.globalAlpha

  context.scale(1600 / width, 900 / height)
  context.fillStyle = color
  context.strokeStyle = color

  for (let i = 0; i < count * Math.sqrt(width * height / 1440000); i++) {
    const t = seed(i + 16) + time * (0.45 + seed(i + 3))
    const x = seed(i) * width
    const size = 1 + seed(i + 12) * 2

    if (kind === "rain") {
      const y = fraction(t * 0.86) * (height + 70)
      context.lineWidth = size * 0.6
      context.beginPath()
      context.moveTo(x + (height / 2 - y) * 0.09, y)
      context.lineTo(x + (height / 2 - y) * 0.09 + size * 1.8, y - size * 20)
      context.stroke()
    } else if (kind === "snow") {
      context.beginPath()
      context.arc(x + Math.sin(t + i) * 42, fraction(t * 0.08) * (height + 20) - 10, size, 0, turn)
      context.fill()
    } else {
      const left = x + 45 * Math.sin(i + t * 0.67)
      const top = seed(i + 1) * height + Math.sin(t * 0.95) * 24
      context.globalAlpha = alpha * (0.5 + Math.sin(i + t * 1.6) * 0.46)
      glow(context, left, top, size * 6, color)
      context.fillStyle = "#ffffdf"
      context.beginPath()
      context.arc(left, top, size, 0, turn)
      context.fill()
    }
  }
}

function atmosphere(context: Context, time: number, color: string, clouds: boolean) {
  const alpha = context.globalAlpha

  context.scale(1, 0.24)

  for (let i = 0; i < 11; i++) {
    const x = fraction(seed(i) + time * (seed(i + 9) + 1) / 135) * 3200 - 800
    const y = seed(i + 5) * 3750
    const radius = 280 + seed(i + 8) * 290

    context.globalAlpha = alpha * 0.65
    glow(context, x, y, radius, color)

    if (clouds) {
      context.fillStyle = color
      context.beginPath()
      context.arc(x, y - radius * 0.25, radius * 0.44, Math.PI, turn)
      context.arc(x + radius * 0.6, y - radius * 0.25, radius * 0.24, Math.PI, turn)
      context.fill()
    }
  }
}

// Drawing each ripple directly from the destination canvas forces a snapshot per strip.
const reflections = new WeakMap<HTMLCanvasElement, Context>()

function reflect(context: Context, y: number, height: number, width: number, time: number, color: string) {
  const { canvas } = context
  const transform = context.getTransform()
  const alpha = context.globalAlpha

  context.fillStyle = color
  context.fillRect(0, 0, 1600, 900)

  if (!y) return

  let surface = reflections.get(canvas)

  if (!surface) {
    const buffer = document.createElement("canvas")
    buffer.width = 1600
    buffer.height = 360
    surface = buffer.getContext("2d", { alpha: false })!
    reflections.set(canvas, surface)
  }

  const depth = Math.min(y, 360)
  surface.drawImage(canvas, transform.e, y - depth, width, depth, 0, 0, width, depth)
  context.globalAlpha = alpha * 0.74
  context.scale(1600 / width, 900 / height)

  for (let top = 0; top < height; top += 3) {
    const wave = Math.sin(top * 0.16 + time) * 5 + Math.sin(top * 0.05 - time * 1.7) * 13
    const distance = (top + 2) / height
    const sourceY = Math.max(0, depth - 3 - distance * depth + wave * distance)

    context.drawImage(surface.canvas, 0, sourceY, width, 3, (wave - 18) * width / 1600, top, width * 1.023, 3)
  }
}

/** @internal */
export function paintScene(
  context: Context,
  scene: Scene,
  artwork: ReadonlyMap<string, HTMLCanvasElement | ImageBitmap>,
  elapsed: number,
  night: number,
  pointer: { x: number; y: number }
) {
  context.fillStyle = scene.background
  context.fillRect(0, 0, 1600, 900)

  for (const layer of scene.layers) {
    if (!layer.visible || !layer.opacity) continue

    const width = layer.width * 16
    const height = layer.height * 9
    const time = elapsed * layer.speed / 100

    context.save()
    context.translate(layer.x * 16, layer.y * 9)
    context.scale(width / 1600, height / 900)
    context.beginPath()

    if (layer.mask === "ellipse") context.ellipse(800, 450, 800, 450, 0, 0, turn)
    else context.rect(0, 0, 1600, 900)

    context.clip()
    context.globalAlpha = layer.opacity / 100

    if (layer.kind !== "water" && layer.depth) {
      const margin = layer.depth / 1400

      context.translate(1600 * margin * (pointer.x - 1), 900 * margin * (pointer.y - 1))
      context.scale(1 + margin * 2, 1 + margin * 2)
    }

    paintLayer(context, layer, artwork, time, width, height)
    context.restore()
  }

  if (scene.strength) {
    context.globalAlpha = scene.strength / 100
    context.fillStyle = scene.tint
    context.fillRect(0, 0, 1600, 900)
  }

  if (night) {
    context.globalAlpha = night * 0.58
    context.fillStyle = "#0d164e"
    context.fillRect(0, 0, 1600, 900)
  }

  context.globalAlpha = 1
}

function paintLayer(
  context: Context,
  layer: Layer,
  artwork: ReadonlyMap<string, HTMLCanvasElement | ImageBitmap>,
  time: number,
  width: number,
  height: number
) {
  const { kind, color } = layer

  switch (kind) {
    case "image":
    case "hills": {
      const image = artwork.get(kind === "image" ? layer.source : color)

      if (!image) break

      const pan = kind === "image" && layer.speed > 0
      const scale = Math.max(width / image.width, height / image.height) * (pan ? 1.08 : 1)
      const w = image.width * scale * 1600 / width
      const h = image.height * scale * 900 / height

      const drift = pan ? Math.sin(time / 9) * Math.min(120, (w - 1600) / 2) : 0

      context.drawImage(image, (1600 - w) / 2 + drift, (900 - h) / 2, w, h)
      break
    }
    case "rain":
    case "snow":
    case "fireflies":
      particles(context, kind, time, color, width, height)
      break
    case "clouds":
    case "fog":
      atmosphere(context, time, color, kind === "clouds")
      break
    case "water":
      reflect(context, layer.y * 9, height, width, time, color)
      break
    case "light": {
      const gradient = context.createLinearGradient(800, 450, 800, 900)
      gradient.addColorStop(0, color + "70")
      gradient.addColorStop(1, color + "00")
      context.fillStyle = gradient

      for (let i = 0; i < 9; i++) {
        const end = 800 + (i - 4) * 148 + Math.sin(time / 4 + i) * 48

        context.beginPath()
        context.moveTo(800, 450)
        context.lineTo(end, 900)
        context.lineTo(end + 40 + seed(i) * 74, 900)
        context.fill()
      }

      glow(context, 800, 450, 450 + 25 * Math.sin(time), color)
      break
    }
  }
}
