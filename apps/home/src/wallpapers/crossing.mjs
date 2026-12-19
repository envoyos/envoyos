/**
 * Morning on the Enoden line. All distances are in the 1600 × 900 stage.
 * @stability unstable
 * @since 0.0.1
 */
// oxlint-disable-next-line effect/no-js-extension-imports -- Portable wallpapers run browser modules.
import { coastRoad, onRoad, street } from "./coast.mjs"

const ink = "#16263e"
const rail = 699
const wheel = 710
const scale = .424
const wire = rail - (wheel - 24) * scale
const period = 180

function disc(ctx, x, y, r, fill) {
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
}

function glow(ctx, x, y, r, color) {
  const halo = ctx.createRadialGradient(x, y, 0, x, y, r)
  halo.addColorStop(0, color)
  halo.addColorStop(1, color.slice(0, 7) + "00")
  ctx.fillStyle = halo
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r)
}

function line(ctx, color, width, path) {
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.stroke(new Path2D(path))
}

function overhead(ctx) {
  ctx.save()
  line(ctx, "#19304bcc", 2, "M285 357 Q873 409 1457 360")
  line(ctx, "#1b3049", 1.6, "M285 " + wire + " H1457")
  line(ctx, ink, 2.4, "M1458 358 L1374 " + wire + " H1458")
  for (const x of [360, 650, 940, 1230]) {
    const t = (x - 285) / 1172
    const y = 357 + 104 * t - 101 * t * t
    line(ctx, "#344967", 1.1, "M" + x + " " + y + " V" + wire)
    ctx.fillStyle = ink
    ctx.fillRect(x - 3, wire - 2, 6, 3)
  }
  ctx.restore()
}

function signal(ctx, post, x, y, size, flash) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size, size)
  ctx.fillStyle = "#33233c77"
  ctx.beginPath()
  ctx.ellipse(12, 0, 183, 24, -.06, 0, Math.PI * 2)
  ctx.fill()
  ctx.drawImage(post, -362, -2150)
  if (flash !== 0) {
    ctx.translate(138 * flash, -1640)
    glow(ctx, 0, 0, 203, "#ff3826cd")
    disc(ctx, 0, 0, 61, "#ed302d")
    disc(ctx, 1, -2, 51, "#ff5142")
    disc(ctx, 1, -5, 36, "#ff8470")
    glow(ctx, 0, -8, 38, "#ffe4a6e5")
    disc(ctx, -22, -32, 8, "#ffe1be")
  }
  ctx.restore()
}

function gate(ctx, x, y, size, progress) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size, Math.abs(size))
  ctx.fillStyle = "#2920358c"
  ctx.beginPath()
  ctx.ellipse(-42, 1, 113, 8, -.055, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = ink
  ctx.fillRect(-39, -158, 79, 161)
  ctx.fillStyle = "#83542b"
  ctx.fillRect(-36, -154, 60, 133)
  ctx.fillStyle = "#e4971b"
  ctx.fillRect(-31, -154, 54, 107)
  ctx.fillStyle = "#35415b"
  ctx.fillRect(26, -154, 11, 132)
  ctx.fillStyle = "#ffcc39"
  ctx.beginPath()
  ctx.moveTo(-31, -152)
  ctx.lineTo(23, -152)
  ctx.lineTo(23, -100)
  ctx.lineTo(-31, -73)
  ctx.fill()
  ctx.fillStyle = "#54314b93"
  ctx.fillRect(-36, -151, 59, 6)
  ctx.fillRect(-36, -56, 59, 2)
  ctx.fillStyle = "#efb375"
  ctx.fillRect(-36, -54, 59, 1)
  for (const x of [-29, 16]) {
    for (const y of [-142, -25]) {
      disc(ctx, x, y, 2.3, "#553245")
      disc(ctx, x - .4, y - 1, 1.1, "#fbc685")
    }
  }
  ctx.fillStyle = ink
  ctx.fillRect(-20, -47, 32, 19)
  ctx.fillStyle = "#ecd4ad"
  ctx.fillRect(-19, -46, 30, 17)
  ctx.fillStyle = "#823736"
  ctx.fillRect(-18, -45, 28, 5)
  ctx.fillStyle = "#54404a"
  for (let i = 0; i < 3; i++) ctx.fillRect(-16, -38 + i * 3, 23 - 3 * i, 1.5)
  ctx.fillStyle = "#48334a"
  for (let y = -84; y < -61; y += 6) ctx.fillRect(-23, y, 34, 3)
  ctx.fillRect(-42, -160, 85, 9)
  ctx.fillStyle = "#ffbd78"
  ctx.fillRect(-42, -160, 85, 2)
  ctx.fillRect(-36, -151, 3, 91)
  ctx.fillStyle = "#3c3244"
  ctx.fillRect(-46, -17, 92, 18)
  ctx.fillStyle = "#8f6770"
  ctx.fillRect(-46, -17, 92, 4)
  ctx.translate(0, -121)
  // The motor slows at both ends of its travel.
  ctx.rotate(-1.51 * (.5 + .5 * Math.cos(Math.PI * progress)))
  ctx.fillStyle = ink
  ctx.fillRect(-41, -9, 1220, 18)
  for (let i = 0; i < 17; i++) {
    ctx.fillStyle = i % 4 === 3 ? "#c34a40" : "#f7c130"
    ctx.fillRect(9 + 69 * i, -8, 35, 15)
  }
  ctx.fillStyle = "#ffddb396"
  ctx.fillRect(-40, -8, 1218, 3)
  ctx.fillStyle = "#231e377d"
  ctx.fillRect(-40, 3, 1218, 5)
  for (const x of [218, 510, 802, 1094]) {
    ctx.fillStyle = "#463448"
    ctx.fillRect(x, -10, 7, 21)
    ctx.fillStyle = "#fac18a"
    ctx.fillRect(x, -10, 2, 13)
  }
  disc(ctx, 1, 3, 21, "#341e336a")
  disc(ctx, 0, 0, 19, ink)
  disc(ctx, -1, -1, 15, "#9b675a")
  disc(ctx, 0, 1, 13, "#443149")
  for (let i = 0; i < 6; i++) disc(ctx, Math.cos(i * 1.047) * 10, Math.sin(i * 1.047) * 10, 1.4, "#cf9173")
  disc(ctx, 0, 0, 6, "#825665")
  disc(ctx, 0, -1, 4, ink)
  ctx.restore()
}

function breeze(ctx, seconds) {
  ctx.save()
  // Flecks of moving light on the shaded lane follow the same gust as the canopy.
  const gust = Math.sin(seconds * 1.4) + .5 * Math.sin(seconds * 3.15)
  for (let i = 0; i < 62; i++) {
    const x = 196 + i * 103 % 535
    const y = 807 + i * 31 % 91
    ctx.globalAlpha = .08 + .075 * Math.sin(i + seconds * 2.7)
    ctx.fillStyle = "#effaff"
    ctx.beginPath()
    ctx.ellipse(x + gust * 6, y + Math.sin(i + seconds) * 3, 6 + i % 11, 2 + i % 3, -.3, 0, 7)
    ctx.fill()
  }
  ctx.globalAlpha = 1
  for (let i = 0; i < 70; i++) {
    const x = i * 131 % 635
    const y = 28 + (1 - x / 640) * 94 * Math.abs(Math.sin(i * 9.6))
    const sway = gust * .18 + Math.sin(seconds * 2.8 + i) * .12
    ctx.fillStyle = ["#86bf28", "#61a531", "#326b39", "#c2dc36", "#146544"][i % 5]
    ctx.beginPath()
    ctx.ellipse(x + 5 * sway, y + 3 * sway, 4 + i % 6, 1.5 + i % 3, Math.sin(i * 47) + sway, 0, 7)
    ctx.fill()
  }
  // A few windblown leaves travel in arcs, catching sunlight as they tumble.
  for (let i = 0; i < 6; i++) {
    const t = (seconds + i * 5.67) % 37
    if (t > 12) continue
    const x = 33 + 171 * i % 534 + t * 69 + 38 * Math.sin(t * 2 + i)
    const y = 32 + t * 77 + 14 * Math.cos(t * 3 + i)
    const tilt = t * 4 + i
    ctx.fillStyle = Math.cos(tilt) > 0 ? "#aed34f" : "#408236"
    ctx.beginPath()
    ctx.ellipse(x, y, 6, 3 * Math.abs(Math.cos(tilt)), tilt * .68, 0, 7)
    ctx.fill()
  }
  ctx.restore()
}

function gulls(ctx, seconds) {
  const t = (seconds + 19) % 41
  if (t > 14) return
  ctx.save()
  ctx.clip(new Path2D("M211 200 L442 136 H1490 L1450 340 H292 Z"))
  ctx.strokeStyle = "#365475"
  ctx.lineCap = "round"
  for (let i = 0; i < 5; i++) {
    const x = 1780 - t * 154 + i * 79
    const y = 310 - i * 18 + Math.sin(t * .7 + i * 7) * 33
    const wing = 3 + Math.sin(t * 8 + i * 2) * 6 * Math.max(0, Math.sin(t * 1.4 + i))
    const span = 11 - i * .95
    ctx.lineWidth = 2.6 - i * .32
    ctx.beginPath()
    ctx.moveTo(x - span, y - wing)
    ctx.quadraticCurveTo(x - span * .38, y - wing - 2, x, y)
    ctx.quadraticCurveTo(x + span * .31, y - wing - 2, x + span, y - wing - 2)
    ctx.stroke()
  }
  ctx.restore()
}

function carriageCel(car) {
  const cel = new OffscreenCanvas(car.width, car.height)
  const ctx = cel.getContext("2d")
  ctx.drawImage(car, 0, 0)

  // Let the real horizon show through the glass, keeping the passengers and ink lines opaque.
  const glass = new Path2D()
  const windows = ctx.getImageData(0, 328, car.width, 121)
  const pixels = windows.data

  for (const [x, end] of [
    [365, 412],
    [453, 497],
    [575, 729],
    [767, 888],
    [926, 1005],
    [1138, 1224],
    [1262, 1409],
    [1448, 1574],
    [1616, 1765],
    [1860, 1902],
    [1949, 1998],
    [2037, 2087]
  ]) {
    glass.roundRect(x, 328, end - x, 121, 7)
    for (let y = 0; y < windows.height; y++) {
      for (let column = x; column < end; column++) {
        const i = (y * windows.width + column) * 4
        const light = Math.max(0, pixels[i + 2] - 129)
        pixels[i + 3] *= 1 - Math.min(.8, light * .011)
      }
    }
  }
  ctx.putImageData(windows, 0, 328)

  return { cel, glass }
}

function train(ctx, car, t, reverse) {
  if (t < 10 || t > 17) return
  const width = car.cel.width * scale
  const front = 1460 - (t - 10) * (1320 + width * 2) / 7
  ctx.save()
  if (reverse) {
    ctx.translate(1600, 0)
    ctx.scale(-1, 1)
  }
  ctx.translate(front, rail)
  // The passing cars cast a shadow across the yellow track panels.
  ctx.fillStyle = "#122e5366"
  ctx.beginPath()
  ctx.moveTo(12, -15)
  ctx.lineTo(2 * width - 15, -15)
  ctx.lineTo(2 * width + (reverse ? -80 : 80), 33)
  ctx.lineTo(reverse ? -80 : 80, 33)
  ctx.fill()
  ctx.fillStyle = "#2e203bc9"
  ctx.fillRect(28, -24, width * 2 - 56, 34)
  ctx.fillStyle = "#30233c70"
  ctx.fillRect(54, 10, width * 2 - 108, 10)
  ctx.fillStyle = ink
  ctx.fillRect(width - 17, -168, 34, 134)
  ctx.fillStyle = "#48546a"
  for (let dx = -9; dx <= 9; dx += 3) ctx.fillRect(width + dx, -164, 1, 118)

  for (let i = 0; i < 2; i++) {
    const rear = i === 1
    const x = rear ? width * 2 : 0
    ctx.save()
    ctx.translate(x, 0)
    ctx.scale(rear ? -scale : scale, scale)
    ctx.translate(0, -wheel)
    ctx.drawImage(car.cel, 0, 0)
    if (rear !== reverse) {
      ctx.save()
      ctx.translate(316, 0)
      ctx.scale(-1, 1)
      ctx.drawImage(car.cel, 128, 483, 60, 33, 128, 483, 60, 33)
      ctx.restore()
    }
    if (rear) {
      for (const lamp of [44, 68]) {
        ctx.fillStyle = "#dd3c34"
        ctx.beginPath()
        ctx.ellipse(lamp, 522, 7, 17, 0, 0, Math.PI * 2)
        ctx.fill()
        glow(ctx, lamp, 522, 38, "#f24631ad")
      }
    } else {
      glow(ctx, 54, 520, 94, "#fff8d69a")
    }
    // Sun glints stay fixed to the bay as successive windows cross the light.
    ctx.clip(car.glass)
    const sunlight = ((reverse ? 943 : 657) - front - x) / (rear ? -scale : scale)
    glow(ctx, sunlight, 404, 225, "#ecffffc9")
    ctx.fillStyle = "#f2ffff47"
    ctx.transform(1, 0, -.4, 1, 152, 0)
    ctx.fillRect(sunlight - 32, 320, 14, 140)
    ctx.fillRect(sunlight - 11, 320, 55, 140)
    ctx.restore()
  }
  ctx.restore()
}

/** @internal */
export function quietCrossing(seconds, disabled) {
  return (disabled.has("Train") || seconds % period > 22) &&
    (disabled.has("Birds") || (seconds + 19) % 41 > 14) &&
    (disabled.has("Traffic") || !onRoad(seconds))
}

/** @internal */
export function prepareCrossing([coast, carriage, post, sheet]) {
  const car = carriageCel(carriage)

  return (ctx, seconds, disabled) => {
    const t = disabled.has("Train") ? 0 : seconds % period
    const flash = t >= 2 && t < 18 ? (Math.floor((t - 2) / .45) % 2 ? 1 : -1) : 0
    const lowered = Math.max(0, Math.min(1, (t - 5) / 4, (22 - t) / 4))

    ctx.drawImage(coast, 0, 0, 1600, 900)
    if (!disabled.has("Birds")) gulls(ctx, seconds)
    ctx.save()
    ctx.clip(street)
    coastRoad(ctx, sheet, seconds, disabled)
    gate(ctx, 536, 672, .455, lowered)
    train(ctx, car, t, Math.floor(seconds / period) % 2 === 1)
    ctx.restore()

    overhead(ctx)
    signal(ctx, post, 465, 713, .155, flash)
    signal(ctx, post, 1160, 713, .155, flash)
    gate(ctx, 1106, 716, -.535, lowered)
    if (!disabled.has("Breeze")) breeze(ctx, seconds)
  }
}
