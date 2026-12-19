/**
 * A summer day above Lauterbrunnen. Coordinates follow the 1672 × 941 illustration.
 * @stability unstable
 * @since 0.0.1
 */
// oxlint-disable-next-line effect/no-js-extension-imports -- Portable wallpapers run browser modules.
import { prepareWater } from "./alpine-water.mjs"

const turn = Math.PI * 2

function vaporSprite() {
  const vapor = new OffscreenCanvas(80, 80)
  const ctx = vapor.getContext("2d")
  const gradient = ctx.createRadialGradient(40, 40, 0, 40, 40, 40)

  gradient.addColorStop(0, "#fff")
  gradient.addColorStop(.5, "#f4faff80")
  gradient.addColorStop(1, "#f4faff00")
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 80, 80)

  return vapor
}

function smoke(ctx, t, vapor) {
  for (let i = 0; i < 32; i++) {
    const age = (t * .098 + i / 32) % 1
    const x = 169 + age * age * 119 + Math.sin(12 * age - t) * (age * 7 + 3)
    const y = 172 - 97 * age + age * 6 * Math.sin(t * .7 + i)
    const r = 5 + 26 * age + 3 * Math.sin(t + i)

    ctx.globalAlpha = .17 * Math.sin(Math.PI * age) ** .55
    ctx.drawImage(vapor, x - r, y - r, r * 2.5, r * 2)
  }

  ctx.globalAlpha = 1
}

function pole(ctx) {
  ctx.lineCap = "round"
  ctx.lineWidth = 4
  ctx.strokeStyle = "#5f3429"
  ctx.beginPath()
  ctx.moveTo(413, 498)
  ctx.lineTo(492, 353)
  ctx.stroke()
  ctx.lineWidth = 1.7
  ctx.strokeStyle = "#ffd088"
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(492, 353, 3.5, 0, turn)
  ctx.fillStyle = "#ffca5a"
  ctx.fill()
}

function pigment(ctx, path, color) {
  ctx.fillStyle = color
  ctx.fill(path)
}

function flag(ctx, t) {
  pole(ctx)
  const billow = t * 4.1 + Math.sin(t * 2) * .7
  const gust = Math.sin(t * 1.58)

  // Follow the angled hoist, letting the free edge curl and drop as the wind eases.
  const cloth = new Path2D()
  const cross = new Path2D()
  const shade = ctx.createLinearGradient(489, 359, 545, 379)

  function edge(path, start, end, depth) {
    const step = start < end ? 1 : -1
    for (let i = start; i !== end + step; i += step) {
      const u = i / 30
      const phase = u * 8 - billow
      const x = 489 + u * (55 + gust * 3) - depth * (.54 - u * .28)
      const y = 359 + (8 - gust * 6) * u + Math.sin(phase) * u * 6 + depth

      path.lineTo(x, y)
    }
  }

  edge(cloth, 0, 30, 0)
  edge(cloth, 30, 0, 53)
  edge(cross, 5, 12, 21)
  edge(cross, 12, 18, 9)
  edge(cross, 18, 25, 21)
  edge(cross, 25, 18, 32)
  edge(cross, 18, 12, 44)
  edge(cross, 12, 5, 32)
  pigment(ctx, cloth, "#ff2132")
  pigment(ctx, cross, "#fffdf6")

  for (let i = 0; i <= 12; i++) {
    const shadow = .18 + .17 * Math.sin(i * .67 - billow)
    shade.addColorStop(i / 12, "rgba(83,0,47," + shadow + ")")
  }
  pigment(ctx, cloth, shade)
}

const canopy = new Path2D("M-35 20 Q-35 -5 0 -5 Q34 -5 35 20 Q30 6 0 6 Q-30 6 -35 20")
const trailingEdge = new Path2D("M-35 20 Q-32 -2 0 1 Q32 2 35 20 Z")
const stripe = new Path2D("M-33 12 Q-4 -6 21 -4 L26 -1 Q2 -1 -33 12")
const tip = new Path2D("M-35 12 Q-25 -5 4 -6 L-34 -5 Z")
const harness = new Path2D("M-3 -5 L0 -1 L8 0 L3 4 Q-5 6 -3 -5")

function flight(ctx, t, distant) {
  const age = ((t + (distant ? 55 : 16)) / (distant ? 153 : 113)) % 1
  const bank = Math.sin(age * turn * 2)
  const x = 525 + (distant ? 1 - age : age) * 755 + bank * 35
  const y = (distant ? 145 : 66) + age * 255 - Math.sin(age * turn) * 52
  const size = (distant ? .42 : .91) + .21 * Math.sin(age * turn)
  const span = size * (1 - .28 * bank * bank)

  ctx.save()
  ctx.globalAlpha = Math.min(1, age * 14, (1 - age) * 14)
  ctx.translate(x, y)
  ctx.rotate((distant ? -1 : 1) * (.19 * bank + .05 * Math.sin(t * .65)))
  ctx.scale(span, size)

  const pilot = -bank * 6 + 1.3 * Math.sin(t * 1.8)
  ctx.strokeStyle = "#233346ac"
  ctx.lineWidth = .6
  ctx.beginPath()
  for (let i = -3; i <= 3; i++) {
    ctx.moveTo(i * 10, 4 + i * i)
    ctx.lineTo(pilot + i * .8, 37)
  }
  ctx.stroke()

  ctx.save()
  ctx.clip(canopy)
  ctx.fillStyle = distant ? "#14a8b8" : "#e33323"
  ctx.fillRect(-36, -6, 72, 28)
  pigment(ctx, trailingEdge, distant ? "#0e5775" : "#92223a")
  pigment(ctx, stripe, "#fff7de")
  pigment(ctx, tip, distant ? "#8ceaff" : "#ffb23f")
  ctx.strokeStyle = "#56264048"
  for (let i = -6; i <= 6; i++) {
    ctx.beginPath()
    ctx.moveTo(5.3 * i, -6)
    ctx.lineTo(4 * i, 18)
    ctx.stroke()
  }
  ctx.restore()

  ctx.translate(pilot, 38)
  ctx.scale(distant ? -1 : 1, 1)
  pigment(ctx, harness, "#182b47")
  ctx.beginPath()
  ctx.arc(-2, -5, 2, 0, turn)
  ctx.fill()
  ctx.restore()
}

function swifts(ctx, t) {
  for (let i = 0; i < 7; i++) {
    const arc = t * .17 + i * 1.74
    const x = 844 + Math.sin(arc) * (160 + i * 34)
    const y = 309 + Math.sin(arc * 2 + i) * 71 + Math.sin(.45 * arc) * 91
    const beat = Math.sin(t * 23 + i) * Math.max(0, Math.sin(arc * 6))
    const scale = .5 + i * .11

    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(.75 * Math.sin(arc))
    ctx.scale(scale, scale)
    ctx.beginPath()
    ctx.moveTo(-9, -3 + beat * 6)
    ctx.quadraticCurveTo(-4, -4, 0, 0)
    ctx.quadraticCurveTo(4, -4, 9, -3 + beat * 6)
    ctx.quadraticCurveTo(4, -2, 0, 2)
    ctx.quadraticCurveTo(-4, -2, -9, -3 + beat * 6)
    ctx.fillStyle = "#173854df"
    ctx.fill()
    ctx.restore()
  }
}

// Separate the articulated parts along the coat markings so the hooves stay planted.
const head = new Path2D("M350 270 L494 157 L586 149 L606 304 L562 466 L351 488 Z")
const tail = new Path2D("M1072 84 L1170 84 L1170 410 L1081 410 L1069 271 L1078 182 Z")
const body = new Path2D("M350 0 H1170 V490 H350 Z")
body.addPath(head)
body.addPath(tail)

// Filter once at roughly twice display size. Sampling the full sheet directly aliases the coat and horns.
function herd(sheet) {
  const cows = new OffscreenCanvas(384, 256)
  const ctx = cows.getContext("2d")
  ctx.imageSmoothingQuality = "high"
  ctx.drawImage(sheet, 0, 0, cows.width, cows.height)

  return cows
}

function pasture(ctx, cows, t, far) {
  ctx.save()
  ctx.translate(far ? 1458 : 1341, far ? 662 : 686)
  const scale = far ? .088 : .115
  ctx.scale(scale, scale)
  ctx.fillStyle = "#25462273"
  ctx.beginPath()
  ctx.ellipse(465, -9, 407, 46, -.033, 0, turn)
  ctx.fill()

  if (far) {
    ctx.drawImage(cows, 100, 125, 180, 130, 0, -511, 720, 520)
  } else {
    ctx.translate(-370, -470)
    ctx.save()
    ctx.clip(body, "evenodd")
    ctx.drawImage(cows, 0, 0, 1536, 1024)
    ctx.restore()

    ctx.save()
    ctx.translate(568, 228)
    ctx.rotate(.035 * Math.sin(2 * t) + .13 * Math.max(0, Math.sin(t * .39)) ** 6)
    ctx.scale(1.05, 1.04)
    ctx.translate(-568, -228)
    ctx.clip(head)
    ctx.drawImage(cows, 0, 0, 1536, 1024)
    ctx.restore()

    ctx.translate(1082, 91)
    ctx.rotate(-.08 - .43 * Math.max(0, Math.sin(t * 1.09)) ** 8)
    ctx.translate(-1082, -91)
    ctx.clip(tail)
    ctx.drawImage(cows, 0, 0, 1536, 1024)
  }
  ctx.restore()
}

function wildflowers(ctx, t) {
  for (let i = 0; i < 68; i++) {
    const x = (i * 97) % 1672
    const y = 959 - (i * 39) % 110

    if ((x > 181 && x < 506) || (x > 763 && x < 1338) || (x > 1400 && x < 1628)) continue

    const sway = Math.sin(t * 2.7 + x * .015) * 4 + Math.sin(t * 4 + i) * 1.7
    const h = 24 + i % 31

    ctx.strokeStyle = i % 2 ? "#597b23" : "#97b630"
    ctx.lineWidth = 1.3
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.quadraticCurveTo(x, y - h / 2, x + sway + 5, y - h)
    ctx.stroke()
    ctx.fillStyle = i % 3 ? "#ffda30" : "#fffde0"
    ctx.save()
    ctx.translate(x + sway + 5, y - h)
    ctx.scale(1, .57 + (i % 3) * .1)
    ctx.rotate(sway * .08)

    for (let petal = 0; petal < 9; petal++) {
      ctx.rotate(turn / 9)
      ctx.beginPath()
      ctx.ellipse(4.5, 0, 3 + i % 3, 1.5, 0, 0, turn)
      ctx.fill()
    }

    ctx.fillStyle = "#ed9423"
    ctx.beginPath()
    ctx.arc(0, 0, 2.4, 0, turn)
    ctx.fill()
    ctx.restore()
  }
}

function butterflies(ctx, t) {
  for (let i = 0; i < 5; i++) {
    const angle = t * (.57 + i * .06) + i * 17
    const x = [128, 620, 1540, 465, 201][i] + Math.sin(angle) * 75 + Math.cos(angle * 3.4) * 19
    const y = 724 + Math.cos(angle * 1.6) * 45 + Math.sin(angle * 6) * 8 + i * 16

    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(Math.cos(angle) * .66)
    ctx.scale(.2 + Math.abs(Math.sin(angle * 27)), 1)
    for (const side of [-1, 1]) {
      ctx.beginPath()
      ctx.ellipse(side * 4, -3, 3.4, 6, side * .79, 0, turn)
      ctx.ellipse(side * 3, 1, 3, 3.6, 0, 0, turn)
      ctx.fillStyle = i % 2 ? "#fff6bd" : "#66cfff"
      ctx.fill()
      ctx.strokeStyle = "#433352"
      ctx.lineWidth = 1
      ctx.stroke()
    }
    ctx.restore()
  }
}

/** @internal */
export function prepareValley([landscape, sheet]) {
  const cows = herd(sheet)
  const vapor = vaporSprite()
  const water = prepareWater(vapor)

  return (ctx, t, disabled) => {
    ctx.save()
    ctx.scale(1600 / 1672, 900 / 941)
    ctx.drawImage(landscape, 0, 0)
    water(ctx, t, disabled)

    if (!disabled.has("Smoke")) smoke(ctx, t, vapor)
    if (!disabled.has("Paragliders")) {
      flight(ctx, t, true)
      flight(ctx, t, false)
    }
    if (!disabled.has("Birds")) swifts(ctx, t)
    if (!disabled.has("Flag")) flag(ctx, t)
    if (!disabled.has("Cows")) {
      pasture(ctx, cows, t, true)
      pasture(ctx, cows, t, false)
    }
    if (!disabled.has("Breeze")) wildflowers(ctx, t)
    if (!disabled.has("Butterflies")) butterflies(ctx, t)
    ctx.restore()
  }
}
