/**
 * Residential level crossing. The near and far barriers frame the single track.
 * @stability unstable
 * @since 0.0.1
 */
const crossingPeriod = 180

function circle(ctx, x, y, r, color) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
}

function metal(ctx, x, width, colors) {
  const paint = ctx.createLinearGradient(x, 0, x + width, 0)
  colors.forEach((color, i) => paint.addColorStop(i / (colors.length - 1), color))
  return paint
}

function signal(ctx, post, warning, t) {
  ctx.drawImage(post, -256, -768, 512, 768)
  if (!warning) return

  const x = Math.floor(t / .45) % 2 === 0 ? -99 : 100
  const y = -471
  const glow = ctx.createRadialGradient(x, y, 2, x, y, 89)
  glow.addColorStop(0, "#ff371db0")
  glow.addColorStop(.4, "#ff1d0a72")
  glow.addColorStop(1, "#ff361800")
  ctx.fillStyle = glow
  ctx.fillRect(x - 90, y - 90, 180, 180)
  circle(ctx, x, y, 30, "#ff331c9e")
  for (let j = -6; j <= 6; j++) {
    for (let k = -6; k <= 6; k++) {
      if (j * j + k * k < 46) circle(ctx, x + j * 4, y + k * 4, 1.4, "#ffa565")
    }
  }
}

// Weather both parts once, so the chips in the paint move with the barrier.
function weather(ctx, width, height) {
  const surface = ctx.getImageData(0, 0, width, height)
  const pixels = surface.data
  let seed = 142
  for (let i = 0; i < pixels.length; i += 4) {
    if (!pixels[i + 3]) continue
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const wear = seed / 4294967296
    const delta = wear < .011 ? -46 : wear > .991 ? 51 : (wear - .5) * 24
    for (let c = 0; c < 3; c++) pixels[i + c] += delta
  }

  ctx.putImageData(surface, 0, 0)
}

function housing(mirrored) {
  const box = new OffscreenCanvas(140, 232)
  const ctx = box.getContext("2d")
  ctx.translate(70, 222)
  ctx.fillStyle = "#292926"
  ctx.fillRect(-63, -209, 117, 213)
  ctx.fillStyle = metal(ctx, 29, 22, ["#705230", "#98713a", "#6a4926", "#4c3828"])
  ctx.fillRect(-60, -204, 111, 181)
  ctx.fillStyle = metal(ctx, -60, 89, ["#83562c", "#c78a36", "#d9a445", "#c89443", "#ac7834", "#d69d38"])
  ctx.fillRect(-60, -204, 89, 181)
  ctx.fillStyle = "#725129"
  for (let j = 0; j < 5; j++) ctx.fillRect(-48, -116 + j * 8, 54, 4)
  ctx.fillRect(-61, -186, 90, 3)
  ctx.fillStyle = "#34291f"
  ctx.fillRect(-52, -53, 72, 36)
  ctx.fillStyle = "#d6c7ac"
  ctx.fillRect(-49, -50, 66, 30)
  ctx.fillStyle = "#473c32"
  ctx.save()
  if (mirrored) {
    ctx.translate(-32, 0)
    ctx.scale(-1, 1)
  }
  ctx.font = "bold 13px sans-serif"
  ctx.textAlign = "center"
  ctx.fillText("踏切注意", -16, -30)
  ctx.restore()
  ctx.fillStyle = "#393a32"
  ctx.fillRect(-65, -213, 122, 12)
  ctx.fillStyle = "#bcb699"
  ctx.fillRect(-65, -213, 122, 3)

  const shade = ctx.createLinearGradient(0, -210, 0, 4)
  shade.addColorStop(0, "#2a1913d9")
  shade.addColorStop(.1, "#321f160f")
  shade.addColorStop(.56, "#ffe7aa20")
  shade.addColorStop(.88, "#4629147a")
  shade.addColorStop(1, "#130d0bd9")
  ctx.fillStyle = shade
  ctx.fillRect(-63, -210, 117, 214)
  for (const y of [-182, -54, -16]) {
    ctx.fillStyle = "#442915c2"
    ctx.fillRect(-60, y, 89, 2)
    ctx.fillStyle = "#ffeeb788"
    ctx.fillRect(-60, y + 2, 89, 1)
  }
  for (const x of [-54, 23]) {
    for (const y of [-195, -30]) {
      circle(ctx, x, y, 3.3, "#342015")
      circle(ctx, x, y - 1, 2.4, "#967c56")
      circle(ctx, x, y - 2, 1.1, "#ffefbc")
    }
  }

  weather(ctx, box.width, box.height)
  return box
}

function barrier() {
  const arm = new OffscreenCanvas(1200, 56)
  const ctx = arm.getContext("2d")
  ctx.translate(65, 28)
  ctx.fillStyle = "#292b27"
  ctx.fillRect(-64, -11, 1198, 22)
  ctx.fillStyle = "#dcae4f"
  for (let i = 0; i < 12; i++) ctx.fillRect(24 + i * 94, -11, 46, 22)
  ctx.fillStyle = "#fff9cd60"
  ctx.fillRect(-54, -9, 1188, 4)
  ctx.fillStyle = "#231d1b70"
  ctx.fillRect(-54, 5, 1188, 6)
  ctx.fillStyle = "#bf4932"
  for (const pos of [287, 757, 1117]) ctx.fillRect(pos, -12, 17, 24)
  const shade = ctx.createLinearGradient(0, -11, 0, 11)
  shade.addColorStop(0, "#25170dc7")
  shade.addColorStop(.24, "#ffedd444")
  shade.addColorStop(.52, "#19130e12")
  shade.addColorStop(1, "#1b100cbc")
  ctx.fillStyle = shade
  ctx.fillRect(-64, -11, 1198, 22)
  for (const radius of [26, 21, 15, 9]) {
    ctx.fillStyle = metal(ctx, -radius, radius * 2, ["#33291e", "#9b825b", "#514535", "#2a221f"])
    ctx.beginPath()
    ctx.arc(0, 0, radius, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = "#1d1715"
    ctx.stroke()
  }
  for (let i = 0; i < 6; i++) {
    const x = Math.cos(i * Math.PI / 3) * 18
    const y = Math.sin(i * Math.PI / 3) * 18
    circle(ctx, x, y, 2.3, "#221c18")
    circle(ctx, x, y - 1, 1.4, "#ceba95")
  }

  weather(ctx, arm.width, arm.height)
  return arm
}

function gate(ctx, post, box, arm, x, y, scale, t) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(scale, Math.abs(scale))
  const warning = t >= 2 && t < 18
  const lowered = Math.max(0, Math.min(1, (t - 5) / 4, (22 - t) / 4))
  const angle = -1.485 * (.5 + .5 * Math.cos(Math.PI * lowered))

  ctx.fillStyle = "#28201e63"
  ctx.beginPath()
  ctx.ellipse(-54, 2, 154, 18, -.08, 0, 7)
  ctx.fill()
  for (const center of [0, 142]) {
    ctx.save()
    ctx.translate(center, 2)
    ctx.scale(1, .19)
    const contact = ctx.createRadialGradient(0, 0, 16, 0, 0, 107)
    contact.addColorStop(0, "#130d0ad9")
    contact.addColorStop(.56, "#2819099e")
    contact.addColorStop(1, "#28190900")
    ctx.fillStyle = contact
    ctx.fillRect(-108, -108, 216, 216)
    ctx.restore()
  }
  signal(ctx, post, warning, t)
  ctx.translate(142, 0)
  ctx.drawImage(box, -70, -222)
  ctx.save()
  ctx.beginPath()
  ctx.rect(-63, -210, 117, 214)
  ctx.clip()
  ctx.translate(-5, -162)
  ctx.rotate(angle)
  ctx.fillStyle = "#1c100b85"
  ctx.fillRect(-64, -12, 190, 24)
  circle(ctx, 0, 0, 27, "#27180f80")
  ctx.restore()
  ctx.translate(0, -169)
  ctx.rotate(angle)
  ctx.drawImage(arm, -65, -28)
  ctx.restore()
}

function train(ctx, car, t) {
  const width = 2050
  const front = (t - 10) * (1600 + width * 3) / 7
  if (front < -150 || front > 1750 + width * 3) return

  const shadow = metal(ctx, front - width * 3 - 66, width * 3 + 132, [
    "#1e191700",
    "#1e191780",
    "#1e191780",
    "#1e191700"
  ])
  ctx.fillStyle = shadow
  ctx.fillRect(front - width * 3 - 66, 581, width * 3 + 132, 108)
  ctx.fillStyle = "#211e1b"
  ctx.fillRect(front - width * 3 + 120, 565, width * 3 - 240, 36)
  for (let i = 0; i < 3; i++) {
    const x = front - (i + 1) * width
    if (x > 1600 || x + width < 0) continue
    ctx.save()
    ctx.translate(i === 2 ? x + width : x, 685)
    if (i === 2) ctx.scale(-1, 1)
    ctx.drawImage(car, 0, -width / 3, width, width / 3)
    // Keep the operator plate legible on the rear, oppositely facing cab.
    if (i === 2) {
      ctx.translate(2 * width * .881, 0)
      ctx.scale(-1, 1)
      ctx.drawImage(
        car,
        1862,
        467,
        102,
        46,
        width * 1862 / car.width,
        -width / 3 + width * 467 / car.width,
        width * 102 / car.width,
        width * 46 / car.width
      )
    }
    ctx.restore()
  }
}

function afternoon(ctx, seconds) {
  ctx.save()
  ctx.globalCompositeOperation = "soft-light"
  const sunlight = ctx.createLinearGradient(0, 0, 1350, 900)
  sunlight.addColorStop(0, "#ffe5ad83")
  sunlight.addColorStop(.65, "#ffd29144")
  sunlight.addColorStop(1, "#645f594a")
  ctx.globalAlpha = .76 + .18 * Math.cos(seconds * .24)
  ctx.fillStyle = sunlight
  ctx.fillRect(0, 0, 1600, 900)

  // Light through a tree canopy shifts slowly on the pavement.
  for (let i = 0; i < 36; i++) {
    const x = 139 + i * 263 % 1380 + Math.sin(seconds * .59 + i) * 10
    const y = 723 + i * 67 % 173 + Math.sin(seconds * .42 + i) * 5
    const light = ctx.createRadialGradient(x, y, 2, x, y, 66)
    light.addColorStop(0, "#fff5d36b")
    light.addColorStop(1, "#fce9c000")
    ctx.globalAlpha = .46 + .35 * Math.cos(i + seconds * .91)
    ctx.fillStyle = light
    ctx.fillRect(x - 66, y - 66, 132, 132)
  }
  ctx.restore()
}

function swallows(ctx, seconds) {
  const t = (seconds + 19) % 41
  if (t > 4) return
  ctx.save()
  ctx.strokeStyle = "#383434"
  ctx.beginPath()
  ctx.rect(677, 0, 213, 77)
  ctx.clip()
  for (let i = 0; i < 3; i++) {
    const x = 615 + t * 125 - i * 31
    const y = 25 + 8 * Math.sin(t * 2) + i * 9
    const wing = 4 * Math.sin(t * 19 + i)
    ctx.beginPath()
    ctx.moveTo(x - 6, y - wing)
    ctx.quadraticCurveTo(x - 3, y - wing - 2, x, y)
    ctx.quadraticCurveTo(x + 3, y - wing - 2, x + 6, y - wing)
    ctx.stroke()
  }
  ctx.restore()
}

/** @internal */
export function prepareCrossing([street, carriage, post]) {
  const near = housing(false)
  const far = housing(true)
  const arm = barrier()

  return (ctx, seconds, disabled) => {
    const t = disabled.has("Train") ? 0 : seconds % crossingPeriod
    ctx.drawImage(street, 0, 0, 1600, 900)
    if (!disabled.has("Birds")) swallows(ctx, seconds)
    gate(ctx, post, far, arm, 1218, 527, -.62, t)
    train(ctx, carriage, t)
    gate(ctx, post, near, arm, 158, 812, 1, t)
    if (!disabled.has("Sunlight")) afternoon(ctx, seconds)
  }
}
