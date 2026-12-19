/**
 * Paint Alpine glow in the source illustration’s 1672 × 941 coordinates.
 * @stability unstable
 * @since 0.0.1
 */
import alpine from "../../../wallpapers/alpine-full.webp"

/** @internal */
export const assets = [alpine] as const

type Brush = OffscreenCanvasRenderingContext2D

function shape(ctx: Brush, path: Path2D, color?: string) {
  if (color) ctx.fillStyle = color
  // oxlint-disable-next-line unicorn/no-array-fill-with-reference-type -- Canvas path, not an array.
  ctx.fill(path)
}

function curve(values: ReadonlyArray<number>, times?: ReadonlyArray<number>) {
  const segments = values.length - 1

  return (progress: number) => {
    let index = 0
    let fraction = 0

    if (times) {
      while (index < segments - 1 && progress > times[index + 1]) index++
      fraction = (progress - times[index]) / (times[index + 1] - times[index])
    } else {
      const scaled = progress * segments
      index = Math.min(segments - 1, Math.floor(scaled))
      fraction = scaled - index
    }

    return values[index] + fraction * (values[index + 1] - values[index])
  }
}

const valley = new Path2D(
  "M324 306H592V402L559 414 547 425 530 428 519 435 483 444 474 450 461 454 448 460 434 456 420 448 400 446 379 435 343 444 324 431Z"
)
const sun = new Path2D(
  "M-10-37H10v2h7v4h6v4h4v4h4v6h4v7h2v20h-2v7h-4v6h-4v4h-4v4h-6v4h-7v2h-20v-2h-7v-4h-6v-4h-4v-4h-4v-6h-4v-7h-2v-20h2v-7h4v-6h4v-4h4v-4h6v-4h7Z"
)
const cloud = new Path2D("M0 0h30v-2h19v2h17v3H21v1H9v-2H0Zm85-2h27v2H85Zm47 2h20v2h-20Z")
const sunTimes = [0, .32, .48, .78, 1]
const sunX = curve([448, 456, 461, 438, 448], sunTimes)
const sunY = curve([435, 475, 490, 399, 435], sunTimes)
const green = curve([242, 174, 165, 250, 242], sunTimes)
const blue = curve([161, 117, 113, 213, 161], sunTimes)
const dusk = curve([0, .12, .48, .49, .09, 0, 0], [0, .15, .31, .47, .63, .78, 1])
const starlight = curve([0, 0, .92, .9, 0, 0], [0, .22, .35, .46, .64, 1])

function sunset(ctx: Brush, seconds: number, still: boolean) {
  const phase = still ? 0 : seconds % 118 / 118

  ctx.save()
  ctx.clip(valley)
  ctx.save()
  ctx.translate(337, 329)
  ctx.scale(224, 174)

  const sky = ctx.createRadialGradient(.5, .65, 0, .5, .65, .51)
  sky.addColorStop(0, "#ffd27a")
  sky.addColorStop(.54, "#ffc178")
  sky.addColorStop(1, "#ffad7900")
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, 1, 1)
  ctx.restore()

  ctx.save()
  ctx.translate(sunX(phase), sunY(phase))
  const light = ctx.createRadialGradient(0, 0, 0, 0, 0, 130)
  light.addColorStop(0, "#fff6a9eb")
  light.addColorStop(.36, "#ffbb518a")
  light.addColorStop(1, "#ff906400")
  ctx.fillStyle = light
  ctx.fillRect(-130, -130, 260, 260)
  shape(ctx, sun, still ? "#fff3b2" : "rgb(255 " + green(phase) + " " + blue(phase) + ")")
  ctx.restore()

  ctx.fillStyle = "#feac73"
  ctx.globalAlpha = .76
  for (let i = 0; i < 3; i++) {
    const duration = 54 + i * 8
    const offset = still ? 0 : -175 + 417 * ((seconds + 24 + i * 9) % duration) / duration
    ctx.save()
    ctx.translate(350 + offset, 389 + i * 23)
    shape(ctx, cloud)
    ctx.restore()
  }
  ctx.restore()

  if (phase === 0) return

  const evening = ctx.createLinearGradient(0, 0, 0, 941)
  evening.addColorStop(0, "#181452")
  evening.addColorStop(.44, "#ab4b90")
  evening.addColorStop(.72, "#4e286d")
  evening.addColorStop(1, "#120d3d")
  ctx.fillStyle = evening
  ctx.globalAlpha = dusk(phase)
  ctx.fillRect(0, 0, 1672, 941)

  const stars = starlight(phase)
  if (stars > 0) {
    ctx.fillStyle = "#ffefd9"
    for (let i = 0; i < 64; i++) {
      ctx.globalAlpha = stars * (.42 + i % 4 * .14)
      ctx.fillRect(354 + i * 337 % 781, 5 + i * 53 % 130, i % 3 === 0 ? 3 : 2, 2)
    }
  }
  ctx.globalAlpha = 1
}

// Sample the exported SVG paths by arc length. Workers cannot measure an SVGPathElement.
const flightX = curve([1190, 992, 797, 602, 405, 207, 11, -185, -383, -579, -770])
const flightY = curve([59, 59, 52, 38, 21, 3, -13, -26, -33, -33, -23, -9, 6, 20, 30, 35, 33, 23, 6, -17, -46])
const flock = [[0, 0, 1], [64, 22, .88], [110, 44, .76]]
const driftX = curve([0, -7, 3, 0])
const driftY = curve([0, 6, -4, 0])
const wings = [
  "M-15-8h6v2h4v2h3v2h4v-3h3v-2h4v-2h6v2h-5v2H7v2H5v2H3v3h-5v-2h-2v-2h-3v-2h-3v-2h-5Z",
  "M-16-4h8v1h5v2h5v-2h4v-2h9v2H8v2H5v2H2v2h-4V1h-3v-2h-5v-1h-6Z",
  "M-15 0h5v-2h7v1h6v-2h6v1h5v2H7v1H3v2h-5V1h-9v1h-4Z",
  "M-12 5V2h3v-3h7v1h5v-2h5v2h3v3h2v3h-2V4H8V2H4v1h-7V2h-4v2h-3v2Z",
  "M-9 8V3h2v-4h5v1h5v-1h4v3h2v6H7V5H5V3H2v1h-4V3h-3v3h-2v2Z"
].map((path) => new Path2D(path))
const glide = [0, 1, 2, 3, 4, 3, 2, 1, 0, 0, 1, 2, 3, 4, 3, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]

function birds(ctx: Brush, seconds: number, still: boolean) {
  const travel = (seconds + 26) % 44 / 44
  const left = 620 + (still ? 0 : flightX(travel))
  const top = 135 + (still ? 0 : flightY(travel))
  ctx.fillStyle = "#211735"

  for (let i = 0; i < flock.length; i++) {
    const [x, y, size] = flock[i]
    const duration = 4.7 + i * .62
    const drift = still ? 0 : seconds % duration / duration
    const beat = 2.53 + i * .12
    const frame = still ? 0 : Math.floor(glide.length * ((seconds + i * .31) % beat) / beat)
    ctx.save()
    ctx.translate(left + x + driftX(drift), top + y + driftY(drift))
    ctx.scale(size, size)
    shape(ctx, wings[glide[frame]])
    ctx.restore()
  }
}

const smokeX = [
  curve([2, 3, 1, -2, 3, 10, 18, 25, 30, 34, 35, 41, 48, 56, 64, 72, 79, 87, 94, 101, 107]),
  curve([0, -3, -3, 0, 5, 12, 18, 24, 28, 33, 40, 48, 55, 62, 69, 75, 80, 84, 87, 90, 93])
]
const smokeY = [
  curve([1, -7, -14, -21, -27, -30, -32, -36, -42, -49, -57, -62, -65, -67, -69, -71, -73, -76, -79, -83, -88]),
  curve([1, -6, -13, -20, -26, -30, -35, -39, -45, -50, -53, -54, -55, -58, -61, -66, -72, -78, -85, -92, -99])
]
const rise = curve([0, .10, .52, 1], [0, .24, .64, 1])
const fade = curve([.5, .86, .68, .39, .18, 0], [0, .04, .2, .48, .7, 1])
const expand = curve([.32, .67, .92, 1.13, 1.45, 1.8])

function puff(color: string) {
  const sprite = new OffscreenCanvas(30, 20)
  const ctx = sprite.getContext("2d")!
  ctx.translate(15, 10)
  shape(ctx, new Path2D("M-9 3v-6h4v-4h7v2h5v4h3v5H5v3H-5V3Z"), color)
  shape(ctx, new Path2D("M-4 4v-4h3v-3h5v-3h4v5h4v5H7v4H0V4Z"), "#d78fb7")
  shape(ctx, new Path2D("M-8-3h3v-3h5v2h-4v3h-4Z"), "#ffdfb3")
  shape(ctx, new Path2D("M10-9h4v3h-4ZM-14 2h3v3h-3Z"), "#ffc3bf")

  return sprite.transferToImageBitmap()
}

function smoke(ctx: Brush, seconds: number, warm: ImageBitmap, pale: ImageBitmap) {
  ctx.save()
  ctx.imageSmoothingEnabled = false
  for (let i = 0; i < 19; i++) {
    const phase = (seconds + i * .4) % 7.6 / 7.6
    const distance = rise(phase)
    const size = expand(phase)
    const x = 1473 + smokeX[i % 2](distance)
    const y = 548 + smokeY[i % 2](distance)

    ctx.globalAlpha = fade(phase)
    ctx.drawImage(i % 3 ? warm : pale, x - 15 * size, y - 10 * size, 30 * size, 20 * size)
  }
  ctx.restore()
}

function lake() {
  const strip = new OffscreenCanvas(1490, 28 * 6)
  const ctx = strip.getContext("2d")!
  for (let i = 0; i < 28; i++) {
    const start = i < 18 ? 290 : 494
    const end = i < 9 ? 1020 : 1450
    const color = ctx.createLinearGradient(start, 0, end, 0)
    color.addColorStop(0, "#9db9ff47")
    color.addColorStop(.28, "#ffbd88")
    color.addColorStop(.54, "#ffc9bdb3")
    color.addColorStop(.86, "#fd89be")
    color.addColorStop(1, "#627ce973")
    ctx.fillStyle = i % 3 ? color : "#302f75"

    for (let j = 0; j < 12; j++) {
      const x = start + (i * 251 + j * 117) % (end - start)
      const width = Math.round((15 + i * .66) * (1 + .63 * Math.cos(j * 2.4 + i)))
      ctx.fillRect(x, i * 6 + j % 3 * 2, width, 2)
    }
  }

  return strip.transferToImageBitmap()
}

const glints = Array.from({ length: 72 }, (_, i) => {
  const cabin = i >= 52
  const x = cabin
    ? (i % 2 ? 1417 : 1480) + Math.round(Math.sin(i * 11) * 13)
    : 540 + Math.round(Math.sin(i * 43) * (40 + i * 2))
  const y = cabin ? 731 + i * 29 % 71 : 640 + i * 4

  return { x, y, duration: 2.6 + i % 13 * .17 }
})
const shimmer = curve([0, .52, .28, .4, 0])
const waveX = curve([-12, 8, 16, 28])
const waveY = curve([-2, 1, 3, 4])
const glintX = curve([-6, 4, 9, -6])
const flash = curve([0, .12, .83, .31, 0, 0])
const pools = [[788, 776], [961, 688], [1246, 843]]
const ripple = new Path2D("M-27 0h12v2h-12Zm43 0h12v2H16Zm-30 4h26v2h-26Zm3-7h20v1h-20Z")
const rippleAlpha = curve([0, .7, 0, 0], [0, .02, .18, 1])

function reflections(ctx: Brush, strip: ImageBitmap, seconds: number, still: boolean) {
  ctx.save()
  ctx.imageSmoothingEnabled = false

  if (!still) {
    for (let i = 0; i < 28; i++) {
      const duration = 4.3 + i % 6 * .45
      const phase = (seconds + i * 1.73) % duration / duration
      const y = 653 + Math.round(i * 6.9)

      ctx.globalAlpha = shimmer(phase)
      ctx.drawImage(strip, 0, i * 6, 1490, 6, Math.round(waveX(phase)), y + Math.round(waveY(phase)), 1490, 6)
    }
  }

  for (let i = 0; i < glints.length; i++) {
    const { x, y, duration } = glints[i]
    const phase = (seconds + i * .73) % duration / duration
    const left = x + (still ? 0 : Math.round(glintX(phase)))

    ctx.globalAlpha = still ? .3 : flash(phase)
    ctx.fillStyle = i % 4 ? "#fff7ae" : "#ff9589"
    if (i % 2) {
      ctx.fillRect(left - 8, y, 17, 2)
      ctx.fillRect(left + 14, y, 5, 2)
    } else {
      ctx.fillRect(left - 16, y, 24, 2)
      ctx.fillRect(left - 10, y + 2, 12, 1)
    }
  }
  ctx.restore()

  if (still) return

  for (let i = 0; i < pools.length; i++) {
    const phase = (seconds + i * 4) % 13 / 13

    if (phase >= .18) continue

    const size = .15 + 1.55 * phase / .18
    ctx.save()
    ctx.translate(pools[i][0], pools[i][1])
    ctx.scale(size, size)
    ctx.globalAlpha = rippleAlpha(phase)
    shape(ctx, ripple, "#ffb28b")
    ctx.restore()
  }
}

const fish = new Path2D("M-10-5l5 3h3v-2h7v2h4v4H5v2h-8V2h-3l-4 3Z")
const fin = new Path2D("M-4 1h11v2H-4ZM4-2h2v2H4Z")
const splash = new Path2D("M-16-1h8v2h-8ZM8-1h8v2H8ZM-9 2H9v2H-9ZM-7-3H7v1H-7Z")
const jumps = [[798, 789, 8], [1190, 833, 17], [624, 720, 1]]
const fishAlpha = curve([0, 1, 1, 0], [0, .003, .033, .036])
const splashAlpha = curve([0, .94, .5, 0], [0, .004, .04, .114])

function trout(ctx: Brush, seconds: number) {
  for (const [x, y, offset] of jumps) {
    const phase = (seconds + offset) % 24 / 24

    if (phase < .036) {
      const t = phase / .036
      ctx.save()
      ctx.translate(x - 44 + 78 * t + 10 * t * t, y - 136 * t * (1 - t))
      ctx.rotate(Math.atan2(272 * t - 136, 78 + 20 * t))
      ctx.globalAlpha = fishAlpha(phase)
      shape(ctx, fish, "#2c2755")
      shape(ctx, fin, "#ffc492")
      ctx.restore()
    }

    for (let side = -1; side <= 1; side += 2) {
      const age = phase - (side > 0 ? .83 / 24 : 0)

      if (age < 0 || age > .114) continue

      ctx.save()
      ctx.translate(x + side * 44, y)
      ctx.globalAlpha = splashAlpha(age)
      ctx.fillStyle = "#ffdfb7"
      ctx.save()
      ctx.scale(.12 + 3.18 * age / .114, .1 + 1.9 * age / .114)
      shape(ctx, splash)
      ctx.restore()

      if (age < .023) {
        const t = age / .023
        const height = -60 * t * (1 - t)
        ctx.fillStyle = "#fff1c6"
        ctx.globalAlpha *= Math.min(1, (.023 - age) / .002)
        for (let sign = -1; sign <= 1; sign += 2) {
          const left = sign * (18 * t - t * t)
          ctx.fillRect(left, height, 3, 3)
          ctx.fillRect(left + 5, height - 3, 2, 2)
        }
      }
      ctx.restore()
    }
  }
}

const trees = [[69, 285, 1], [189, 449, .65], [1585, 428, .67], [1346, 490, .4], [301, 710, .58]]
const trunk = new Path2D("M-2 59V-5H2v15h4v5H2v12h6v-2h3v7H4v6h-9v-5h-8v-4h5v-3h6v-9h-5v-4h5Z")
const branch = new Path2D("M-3 0h-8v3h-7v5h-6V6h-4v7h6v4h5v-4h12V9H4v5h5v-3h6v6h6v-4h7v-3h6V6h-8V3h-7V0H4v-4h-7Z")
const gust = curve([0, 1.6, 1, 2.1, -.6, 0])
const sway = curve([-2, 3, -4, 1, -2])

function pines(ctx: Brush, seconds: number, still: boolean) {
  for (let index = 0; index < trees.length; index++) {
    const [x, y, size] = trees[index]
    const period = 6 + index * .29
    const phase = (seconds + index * 1.32) % period / period
    ctx.save()
    ctx.translate(x, y + size * 120)
    ctx.scale(size, size)
    if (!still) ctx.rotate(gust(phase) * Math.PI / 180)
    ctx.translate(0, -120)
    shape(ctx, trunk, index < 2 ? "#111730" : "#181b39")

    for (let i = 0; i < 8; i++) {
      const duration = 2.8 + i * .13
      const t = (seconds + i * .19) % duration / duration
      ctx.save()
      ctx.translate(0, 37 + i * 15)
      ctx.scale(.42 + i * .14, .87)
      if (!still) ctx.rotate(sway(t) * Math.PI / 180)
      shape(ctx, branch)
      ctx.restore()
    }
    ctx.restore()
  }
}

const windows = new Path2D("M1409 621h10v20h-10Zm14 0h10v20h-10Zm49 1h9v19h-9Zm14 0h8v19h-8Z")
const reflected = new Path2D("M1410 741h18v2h-18Zm62 16h23v2h-23Zm-67 8h24v2h-24Z")
const flicker = curve([.05, .29, .17, .41, .12, .08, .24, .05])
const sparkle = curve([.6, .12, .37, .08, .43, .5, .31, .6])

/** @internal */
export function prepare([background]: ReadonlyArray<ImageBitmap>) {
  const strip = lake()
  const warm = puff("#ffc0a1")
  const pale = puff("#ffceae")

  return (ctx: Brush, seconds: number, disabled: ReadonlySet<string>) => {
    ctx.scale(1600 / 1672, 900 / 941)
    ctx.drawImage(background, 0, 0, 1672, 941)
    sunset(ctx, seconds, disabled.has("Sunset"))
    birds(ctx, seconds, disabled.has("Birds"))
    if (!disabled.has("Smoke")) smoke(ctx, seconds, warm, pale)
    reflections(ctx, strip, seconds, disabled.has("Reflections"))
    if (!disabled.has("Trout")) trout(ctx, seconds)
    pines(ctx, seconds, disabled.has("Pines"))

    const phase = seconds % 4.3 / 4.3
    const still = disabled.has("Hearth")
    ctx.fillStyle = "#ffb84e"
    ctx.globalAlpha = still ? .1 : flicker(phase)
    shape(ctx, windows)
    ctx.globalAlpha = still ? .2 : sparkle(phase)
    shape(ctx, reflected)
  }
}
