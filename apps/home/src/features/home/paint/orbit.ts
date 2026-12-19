/**
 * Draw Far orbit from a single atlas rendered from the Space illustration.
 * @stability unstable
 * @since 0.0.1
 */
import atlas from "../../../wallpapers/orbit-atlas.webp"

/** @internal */
export const assets = [atlas] as const

type Context = OffscreenCanvasRenderingContext2D

const turn = 2 * Math.PI
const twinkle = [.4, 1, .5, .65, .4]

const stars = [
  [318, 173],
  [104, 508],
  [460, 360],
  [371, 509],
  [150, 222],
  [631, 92],
  [1063, 78],
  [1210, 445],
  [1357, 328],
  [1488, 76],
  [1313, 181],
  [1140, 635],
  [783, 674]
]

const meteors = [
  [794, -52, 1.05, .65],
  [814, -35, .54, .31],
  [1630, 264, .94, 15.8],
  [1520, 257, .42, 15.65],
  [510, 128, .62, 12.2],
  [1260, -38, .72, 9.15],
  [591, 35, .73, 5.1],
  [668, 44, .31, 4.91],
  [1542, -32, .58, 2.85]
]

const winds = [
  [-183, 34, 21],
  [-116, 26, 7],
  [-90, 39, 32],
  [-51, 27, 16],
  [49, 33, 11],
  [82, 31, 24],
  [166, 29, 22],
  [187, 43, 11]
]

const clouds = [
  new Path2D("M-136-5Q-43-4-33-10T15-8Q56-4 118-5Q39 0 3-4T-44-4Q-54-1-136-5M-30 0Q6 5 88 0Q30 10-30 0"),
  new Path2D("M-96 0Q-22-2-8-6T26-6Q69-2 138-4Q96 2 31-1T-96 0M-48 9Q-2 4 34 9Q-14 9-48 9")
]

const storm = {
  eye: new Path2D("M-34-8A35 35 0 0 1 34 1Q9-34-17-12Q-34 5-1 16Q-37 14-34-8M27 4Q18 34-19 28Q7 42 27 4"),
  curl: new Path2D("M-94 2 Q-11-29 23 0 Q-3 18-30 14 Q-1 11 11 2 Q-18-21-94 2"),
  plume: new Path2D(
    "M-122-127q128 29 206-5t112 6q-96 9-117 15q-30 13-201-16 M-178-88q118 17 133 9t104-2q-130 24-237-7"
  )
}

const rings = [[440, 43], [484, 50], [533, 57], [587, 67]]
const ice = [
  [0, 3.4, "#fff3cb99", [81, 29, 7, 111, 5, 45, 24, 200, 75, 14, 2, 361]],
  [9, 4, "#e9f6ffb3", [2, 18, 3, 70, 1, 65, 3, 181, 1, 28, 2, 58]],
  [-3, 5, "#14193d4d", [2, 78, 40, 212, 118, 300]]
] satisfies Array<[number, number, string, Array<number>]>

function interpolate(phase: number, values: Array<number>) {
  const position = phase * (values.length - 1)
  const index = Math.floor(position)

  return values[index] + (values[index + 1] - values[index]) * (position - index)
}

function sky(ctx: Context, sheet: ImageBitmap, time: number, disabled: ReadonlySet<string>) {
  ctx.drawImage(sheet, 0, 0, 1600, 900, 0, 0, 1600, 900)

  const fixed = disabled.has("Starlight")

  for (const [i, [x, y]] of stars.entries()) {
    const size = 60 * (.3 + (i * 713 % 11) * .08)
    ctx.globalAlpha = fixed
      ? 1
      : interpolate((time + i * .72) / (5 + i % 4) % 1, twinkle)
    ctx.drawImage(sheet, 1128, 1388, 60, 60, x - size / 2, y - size / 2, size, size)
  }

  ctx.globalAlpha = 1

  if (disabled.has("Meteors")) return

  for (const [x, y, size, delay] of meteors) {
    const phase = (time + delay) / 19 % 1

    if (phase >= .062) continue

    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(-26 * Math.PI / 180)
    ctx.scale(size, size)
    ctx.translate(-580 * phase / .062, 0)
    ctx.globalAlpha = Math.min(1, phase / .012, (.062 - phase) / .029)
    ctx.drawImage(sheet, 1244, 1388, 252, 48, -23, -24, 252, 48)
    ctx.drawImage(sheet, 1496, 1388, 36, 32, 1 + phase * 41 / .061, -18 + phase * 7 / .061, 36, 32)
    ctx.restore()
  }
}

function atmosphere(ctx: Context, sheet: ImageBitmap, time: number, active: boolean) {
  ctx.save()
  ctx.beginPath()
  ctx.arc(0, 0, 278, 0, turn)
  ctx.clip()

  for (const [i, [height, period, delay]] of winds.entries()) {
    const bend = 54 - height * .12
    const phase = (time + delay) / period % 1

    for (let half = 0; half < 2; half++) {
      const progress = (phase + half * .5) % 1
      const x = active ? -Math.cos(progress * Math.PI) : 0

      ctx.save()
      ctx.translate(355 * x, height - bend * x * x / 2)
      ctx.rotate(Math.atan(-bend * x / 355))
      ctx.scale(active ? 1 - .9 * Math.abs(progress * 2 - 1) : 1, 1)
      ctx.fillStyle = i % 3 === 0 ? "#bd3b38" : "#ffe9b7"
      ctx.globalAlpha = i % 2 === 0 ? .48 : .63
      ctx.fill(clouds[i % 2])
      ctx.restore()
    }
  }

  const across = active ? (time + 15) % 36 / 18 - 1 : 0

  ctx.save()
  ctx.translate(across * 550 - 64, 9 - 35 * Math.abs(across))
  ctx.rotate(Math.PI / 90)

  // The long storm fits beside the globe sprites when stored vertically.
  ctx.save()
  ctx.rotate(Math.PI / 2)
  ctx.drawImage(sheet, 1376, 1434, 96, 518, -48, -259, 96, 518)
  ctx.restore()

  ctx.save()
  ctx.translate(-30, 0)
  ctx.scale(1, .38)

  if (active) ctx.rotate(-turn * time / 9)

  ctx.fillStyle = "#ffb065"
  ctx.fill(storm.eye)
  ctx.restore()

  ctx.fillStyle = "#ffdd94"
  ctx.fill(storm.curl)
  ctx.restore()

  if (active) ctx.translate((time + 24) % 48 / 48 * 900 - 450, 0)

  ctx.globalAlpha = .73
  ctx.fillStyle = "#ffe6b6"
  ctx.fill(storm.plume)
  ctx.restore()
}

function drawRings(ctx: Context, sheet: ImageBitmap, time: number, active: boolean, front: boolean) {
  const offset = front ? 0 : -142
  ctx.drawImage(sheet, 0, 2096 + offset, 1280, 142, -640, offset, 1280, 142)
  ctx.save()
  ctx.scale(1, .214)

  for (const [i, [radius, period]] of rings.entries()) {
    const rotation = active ? turn * (time + 5 + i * 9) / period : 0

    for (const [delta, width, paint, dashes] of ice) {
      const r = radius + delta

      ctx.lineWidth = width
      ctx.strokeStyle = paint
      ctx.setLineDash(dashes)
      ctx.lineDashOffset = (rotation + (front ? 0 : Math.PI)) * r
      ctx.beginPath()
      ctx.arc(0, 0, r, front ? 0 : Math.PI, front ? Math.PI : turn)
      ctx.stroke()
    }
  }

  ctx.restore()
}

// The SVG moon covers equal distances along its ellipse in equal time.
function moonTrack() {
  const distance = [0]

  for (let i = 0; i < 512; i++) {
    const angle = (i + .5) * Math.PI / 512
    distance.push(distance[i] + Math.hypot(580 * Math.sin(angle), 166 * Math.cos(angle)))
  }

  return (phase: number) => {
    const target = distance[512] * phase
    let low = 0
    let high = 512

    while (high - low > 1) {
      const mid = (low + high) >> 1
      if (distance[mid] < target) low = mid
      else high = mid
    }

    return (low + (target - distance[low]) / (distance[high] - distance[low])) * Math.PI / 512
  }
}

const trajectory = moonTrack()

function planet(ctx: Context, sheet: ImageBitmap, time: number, disabled: ReadonlySet<string>) {
  const phase = (time + 14) % 74 / 74
  const angle = trajectory(phase * 2 % 1) + (phase < .5 ? 0 : Math.PI)
  const fixed = disabled.has("Orbit")
  const x = fixed ? -210 : -580 * Math.cos(angle)
  const y = fixed ? 155 : 166 * Math.sin(angle)
  const spinning = !disabled.has("Rings")

  ctx.save()
  ctx.translate(910, 352)
  ctx.rotate(-Math.PI / 10)

  if (y < 0) ctx.drawImage(sheet, 1188, 1388, 56, 56, x - 28, y - 28, 56, 56)

  drawRings(ctx, sheet, time, spinning, false)
  ctx.drawImage(sheet, 0, 1388, 564, 564, -282, -282, 564, 564)
  atmosphere(ctx, sheet, time, !disabled.has("Atmosphere"))
  ctx.drawImage(sheet, 564, 1388, 564, 564, -282, -282, 564, 564)
  drawRings(ctx, sheet, time, spinning, true)

  if (y >= 0) ctx.drawImage(sheet, 1188, 1388, 56, 56, x - 28, y - 28, 56, 56)
  ctx.restore()
}

const waypoints = [[0, 0, 0], [.34, 88, -12], [.5, 112, 1], [.84, 26, 11], [1, 0, 0]]

function explorer(ctx: Context, sheet: ImageBitmap, time: number, active: boolean) {
  const phase = active ? time % 47 / 47 : 0
  const index = waypoints.findIndex(([at]) => at > phase)
  const [start, x, y] = waypoints[index - 1]
  const [end, u, v] = waypoints[index]
  const t = (phase - start) / (end - start)
  const progress = t * t * (3 - 2 * t)

  ctx.save()
  ctx.translate(633 + (u - x) * progress + x, 626 + (v - y) * progress + y)
  ctx.scale(.86, .86)

  if (active) ctx.rotate(interpolate(time % 13 / 13, [-12, -4, -7, -12]) * Math.PI / 180)

  const flicker = time % 1.1 / 1.1
  const width = active ? interpolate(flicker, [.65, 1, .83, 1, .78, .65]) : 1
  const height = active ? interpolate(flicker, [.92, 1, .88, 1, .8, .92]) : 1

  ctx.drawImage(
    sheet,
    1264,
    1452,
    94,
    14,
    -44 - 92 * width * .92,
    -6 - 7 * height * .92,
    94 * width * .92,
    14 * height * .92
  )
  ctx.drawImage(sheet, 1264, 1452, 94, 14, -44 - 92 * width, 10 - 7 * height, 94 * width, 14 * height)
  ctx.drawImage(sheet, 1128, 1452, 136, 64, -76, -32, 136, 64)

  const flash = time % 2.4 / 2.4
  ctx.globalAlpha = active ? .12 + .88 * Math.max(0, Math.min((flash - .88) / .05, (1 - flash) / .07)) : 1
  ctx.drawImage(sheet, 1532, 1388, 32, 32, -78, 8, 22, 22)
  ctx.restore()
}

/** @internal */
export function prepare(images: ReadonlyArray<ImageBitmap>) {
  const sheet = images[0]

  return (ctx: Context, time: number, disabled: ReadonlySet<string>) => {
    sky(ctx, sheet, time, disabled)
    planet(ctx, sheet, time, disabled)
    ctx.drawImage(sheet, 1132, 1524, 232, 232, -110, 164, 1070, 1070)
    explorer(ctx, sheet, time, !disabled.has("Explorer"))
    ctx.drawImage(sheet, 0, 904, 1600, 480, 0, 420, 1600, 480)

    const flash = time % 4
    ctx.globalAlpha = disabled.has("Explorer") ? 1 : .1 + .9 * Math.max(0, Math.min(flash / .2, (.56 - flash) / .36))
    ctx.drawImage(sheet, 1532, 1388, 32, 32, 1212, 519, 32, 32)
    ctx.globalAlpha = 1
  }
}
