/**
 * Coastal road and water between the Enoden track and Enoshima.
 * @stability unstable
 * @since 0.0.1
 */
const van = [88, 67, 490, 316]
const scooter = [795, 452, 378, 347]
const car = [675, 76, 534, 303]
const bus = [20, 466, 687, 331]
const fishingBoat = [21, 839, 617, 354]
const yacht = [728, 814, 451, 394]

const wheels = new Map([
  [van, [119, 430, 47]],
  [car, [114, 421, 50]],
  [bus, [189, 525, 44]],
  [scooter, [65, 319, 46]]
])

// In left-hand traffic the nearer lane moves to the right in this view.
const traffic = [
  { sprite: van, offset: 0, duration: 5.7, width: 161, right: false },
  { sprite: scooter, offset: 4.6, duration: 5.1, width: 94, right: true },
  { sprite: car, offset: 19, duration: 4.9, width: 178, right: true },
  { sprite: bus, offset: 27, duration: 7.8, width: 342, right: false },
  { sprite: scooter, offset: 37, duration: 5.6, width: 94, right: true },
  { sprite: van, offset: 41, duration: 5.1, width: 161, right: false },
  { sprite: car, offset: 51, duration: 4.6, width: 178, right: true }
]

/** @internal */
export function onRoad(seconds) {
  const t = seconds % 61
  return traffic.some(({ offset, duration }) => t >= offset && t <= offset + duration)
}

function road(ctx, sheet, seconds) {
  const t = seconds % 61

  for (const { sprite, offset, duration, width, right } of traffic) {
    const progress = (t - offset) / duration
    if (progress < 0 || progress > 1) continue
    const x = 270 - width / 2 + (right ? progress : 1 - progress) * (1180 + width)
    const y = right ? 656 : 626
    const height = width * sprite[3] / sprite[2]
    ctx.fillStyle = "#20365485"
    ctx.beginPath()
    ctx.ellipse(x + 9, y - 1, width * .49, 6, 0, 0, Math.PI * 2)
    ctx.fill()
    const bounce = Math.sin(progress * 58) * .53
    ctx.drawImage(sheet, ...sprite, x - width / 2, y - height + bounce, width, height)

    // Rotate the hubs by the distance travelled along the road.
    const [leftHub, rightHub, radius] = wheels.get(sprite)
    const scale = width / sprite[2]
    for (const hub of [leftHub, rightHub]) {
      ctx.save()
      ctx.translate(x + (hub - sprite[2] / 2) * scale, y + bounce - radius * scale)
      ctx.rotate(x / (radius * scale))
      const r = radius * .54
      ctx.beginPath()
      ctx.arc(0, 0, r * scale, 0, Math.PI * 2)
      ctx.clip()
      ctx.drawImage(
        sheet,
        sprite[0] + hub - r,
        sprite[1] + sprite[3] - radius - r,
        2 * r,
        2 * r,
        -r * scale,
        -r * scale,
        2 * r * scale,
        2 * r * scale
      )
      ctx.restore()
    }
  }
}

function boat(ctx, sheet, seconds, sail) {
  const crop = sail ? yacht : fishingBoat
  const x = sail ? 190 + (seconds * 4.7 + 370) % 1370 : 1520 - (seconds * 13.5 + 445) % 1420
  const y = (sail ? 444 : 502) + Math.sin(seconds * 2.2 + x * .05) * 1.1
  const width = sail ? 52 : 86
  const height = width * crop[3] / crop[2]
  ctx.save()
  ctx.translate(x, y)
  ctx.globalAlpha = sail ? .85 : .94
  ctx.rotate(.025 * Math.sin(seconds * 1.7 + x))
  ctx.drawImage(sheet, ...crop, -width / 2, -height + 2, width, height)
  ctx.fillStyle = "#075d9296"
  ctx.fillRect(-width * .39, 0, width * .78, 2)
  if (sail) ctx.scale(-1, 1)
  for (let i = 0; i < 32; i++) {
    const age = (i / 32 + seconds * .47) % 1
    ctx.fillStyle = "#edffff"
    ctx.globalAlpha = (1 - age) * .86
    ctx.fillRect(width * (.15 + age * (sail ? .9 : 1.55)), Math.sin(29 * i) * age * 6, 6 + 6 * Math.sin(i), 1.4)
  }
  ctx.restore()
}

function water(ctx, seconds) {
  const phase = seconds * 1.9
  ctx.save()
  for (let i = 0; i < 186; i++) {
    const y = 377 + i * 53 % 178
    const x = 328 + i * 397 % 1002
    const wave = phase * (.43 + i % 3 * .12) + i * 7.13
    const length = (8 + i % 49) * Math.sin(wave) ** 2
    ctx.globalAlpha = .22 + .13 * Math.sin(wave)
    ctx.fillStyle = i % 3 ? "#e3fcff" : "#0362b9"
    ctx.beginPath()
    ctx.moveTo(x - length, y)
    ctx.lineTo(x + Math.sin(wave) * 12, y - 1.4)
    ctx.lineTo(x + length, y - .6)
    ctx.lineTo(x, y + 1)
    ctx.fill()
  }
  for (let i = 0; i < 333; i++) {
    const x = 657 + Math.sin(i * 58.4) * (65 + i * 1.22) + Math.sin(phase * .42 + i) * 7
    const y = 377 + i * 43 % 181
    const light = Math.sin(phase * (1.1 + i % 5 * .28) + i * 7.12)
    if (light < .28) continue
    ctx.globalAlpha = light * light
    ctx.fillStyle = "#fff"
    ctx.fillRect(x, y + Math.sin(phase + i) * 1.3, (2 + i % 9) * light, 2)
    if (i % 6 === 0 && light > .85) {
      const length = (light - .85) * 64
      ctx.fillRect(x + 3, y - length, 1, length * 2)
      ctx.fillRect(x + 3 - length, y, length * 2, 1)
    }
  }
  // Long swells rise into small broken whitecaps as they approach the seawall.
  for (let i = 0; i < 16; i++) {
    const age = (seconds * .15 + i * .618) % 1
    const width = 44 + 110 * age
    const x = 368 + (i * 317) % 930 + age * 48
    const y = 438 + age * 119
    ctx.globalAlpha = Math.sin(age * Math.PI) * .42
    ctx.strokeStyle = "#005ea0"
    ctx.lineWidth = 1 + 3 * age
    ctx.beginPath()
    ctx.moveTo(x - width * .5, y + 1)
    ctx.quadraticCurveTo(x, y - 6 * age, x + width * .5, y)
    ctx.stroke()
    ctx.strokeStyle = "#ecffff"
    ctx.lineWidth = 2 * age + .5
    ctx.setLineDash([9, 4, 3, 2, 17, 6])
    ctx.stroke()
    ctx.setLineDash([])
  }
  ctx.restore()
}

// The train and cars pass behind the embankment, mirror and hydrangeas.
/** @internal */
export const street = new Path2D(
  "M302 339 L307 405 300 414 297 459 314 462 399 662 428 718 1296 723 1296 666 1285 661 1292 655 1277 651 1284 641 1282 637 1299 614 1293 612 1304 603 1314 603 1323 582 1349 574 1346 562 1359 552 1353 548 1361 536 1358 524 1374 526 1374 517 1388 517 A42 42 0 1 1 1440 504 L1440 339 Z"
)

/** @internal */
export function coastRoad(ctx, sheet, seconds, disabled) {
  if (!disabled.has("Sunlight")) water(ctx, seconds)
  if (!disabled.has("Boats")) {
    boat(ctx, sheet, seconds, true)
    boat(ctx, sheet, seconds, false)
  }
  if (!disabled.has("Traffic")) road(ctx, sheet, seconds)
}
