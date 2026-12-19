/**
 * Project rotating plasma onto the near disk and the two bent images of its far side.
 * @stability unstable
 * @since 0.0.1
 */
const tau = 2 * Math.PI
const clamp = (x) => Math.min(1, Math.max(0, x))

function smooth(x) {
  const t = clamp(x)
  return t * t * (3 - 2 * t)
}

// Periodic turbulence in orbital coordinates. Stretch the eddies along the flow.
function plasma() {
  const dust = new Float32Array(512 * 512)
  let seed = 704
  for (let i = 0; i < dust.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    dust[i] = seed / 4294967296
  }

  function noise(x, y) {
    const u = Math.floor(x)
    const v = Math.floor(y)
    const dx = x - u
    const dy = y - v
    const a = (v & 511) << 9
    const b = ((v + 1) & 511) << 9
    const p = u & 511
    const q = (u + 1) & 511

    return (dust[a + p] * (1 - dx) + dust[a + q] * dx) * (1 - dy) + (dust[b + p] * (1 - dx) + dust[b + q] * dx) * dy
  }

  const field = new Float32Array(512 * 1024)
  for (let row = 0; row < 1024; row++) {
    const radius = row * 2.4 / 1024 + .8
    const size = 5 + 1.8 * Math.exp(radius)
    for (let column = 0; column < 512; column++) {
      const x = Math.cos(column * tau / 512) * size
      const y = Math.sin(column * tau / 512) * size
      const lane = radius + .022 * noise(x + radius * 36, y + radius * 36) +
        .009 * noise(3 * x + radius * 75, 3 * y + radius * 75)
      const billow = .65 * noise(4 * x + lane * 37, 4 * y + lane * 37) +
        .35 * noise(9 * x + lane * 70, 9 * y + lane * 70)
      const waves = .34 * noise(x + lane * 33, y + lane * 33) + .32 * noise(1.4 * x + lane * 97, 1.4 * y + lane * 97) +
        .21 * noise(3 * x + lane * 210, 3 * y + lane * 210) + .13 * noise(6 * x + lane * 470, 6 * y + lane * 470)

      field[row * 512 + column] = (.018 + waves * 1.35 + billow * .56) ** 2.2 - .975
    }
  }

  return field
}

function flow(image) {
  const width = 960
  const height = 540
  const surface = new OffscreenCanvas(width, height)
  const brush = surface.getContext("2d", { willReadFrequently: true })
  brush.drawImage(image, 0, 0, width, height)
  const light = brush.getImageData(0, 0, width, height).data
  const layer = brush.createImageData(width, height)
  const ink = new Uint32Array(layer.data.buffer)
  const field = plasma()
  const pixels = new Uint32Array(ink.length)
  let count = 0
  const projection = new Float32Array(ink.length * 4)
  const channels = new Uint32Array(ink.length)

  // Compute ray intersections and masks once. The drawn shadow and photon ring stay stationary.
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      const dx = x * 2 - 1688
      const dy = y * 2 - 385
      const along = .951 * dx - .309 * dy
      const near = .309 * dx + .951 * dy
      const distance = Math.hypot(dx, dy)
      const radius = Math.hypot(along, near / .168)
      const depth = near + (Math.abs(along) * .034)
      const front = smooth((depth - 56) / 64) * smooth((275 - depth) / 100) * smooth((1710 - radius) / 560)
      const lens = smooth((distance - 356) / 24) * smooth((700 - distance) / 205) * (1 - smooth((near - 35) / 125))
      const intensity = Math.max(front, lens * .91) * smooth((light[4 * i] - 32) / 85) *
        (1 - .94 * smooth((light[4 * i + 2] - 128) / 124))
      if (intensity < .01) continue

      const direct = front > lens
      const r = direct ? radius : distance
      const angle = direct ? Math.atan2(near / .168, along) : Math.atan2(dy, dx)
      const phase = angle * 512 / tau
      const lane = direct ? Math.log(r / 320) / 2.4 : (distance - 350) / 450
      const velocity = (direct ? 1 : -1) * 512 * .0597 * Math.exp(-3.6 * lane)

      pixels[count] = i
      projection[count * 4] = phase
      projection[count * 4 + 1] = clamp(lane) * 1022
      projection[count * 4 + 2] = velocity
      projection[count * 4 + 3] = intensity
      channels[count] = light[i * 4 + 1] > 185 ? 0xf6f6ff : 0x85caff
      count++
    }
  }

  return (ctx, seconds) => {
    const fade = smooth(seconds * 2.5)
    for (let j = 0; j < count; j++) {
      const k = j * 4
      const radial = projection[k + 1]
      const u = projection[k] - seconds * projection[k + 2]
      const a = Math.floor(u)
      const row = Math.floor(radial) * 512
      const frac = u - a
      const dy = radial % 1
      const left = row + (a & 511)
      const right = row + ((a + 1) & 511)
      const density = (field[left] * (1 - frac) + field[right] * frac) * (1 - dy) +
        (field[left + 512] * (1 - frac) + field[right + 512] * frac) * dy
      const opacity = Math.min(214, Math.abs(density) * projection[k + 3] * fade * 232)

      ink[pixels[j]] = (opacity << 24) | (density > 0 ? channels[j] : 0x0e0912)
    }

    brush.putImageData(layer, 0, 0)
    ctx.drawImage(surface, 0, 0, 1920, 1080)
  }
}

/** @internal */
export function prepareHorizon([image]) {
  let animate
  return (ctx, seconds, disabled) => {
    ctx.drawImage(image, 0, 0, 1600, 900)
    if (!seconds) return

    ctx.save()
    ctx.scale(1600 / 1920, 900 / 1080)
    if (!disabled.has("Disk")) {
      animate ??= flow(image)
      animate(ctx, seconds)
    }

    ctx.globalCompositeOperation = "screen"
    const fade = smooth(seconds)
    if (!disabled.has("Stars")) {
      ctx.fillStyle = "#ffe9d3"
      for (let i = 1; i <= 142; i++) {
        ctx.globalAlpha = fade * .48 * Math.sin(i * 5 + seconds * (.19 + i % 3 * .14)) ** 4
        const size = i % 7 ? 1 : 1.8
        ctx.fillRect(i * 647 % 935, i * i * 37 % 600, size, size)
      }
    }
    if (!disabled.has("Glow")) {
      ctx.globalAlpha = fade * (.25 + .18 * Math.sin(seconds * .68))
      const halo = ctx.createRadialGradient(850, 384, 1, 850, 384, 26)
      halo.addColorStop(0, "#fff2d4")
      halo.addColorStop(1, "#ffaf6400")
      ctx.fillStyle = halo
      ctx.fillRect(824, 358, 52, 52)
      ctx.translate(1688, 385)
      ctx.rotate(-seconds * .32)
      const glint = ctx.createRadialGradient(362, 0, 1, 362, 0, 98)
      glint.addColorStop(0, "#fff4e9")
      glint.addColorStop(1, "#ffad7700")
      ctx.fillStyle = glint
      ctx.fillRect(264, -98, 196, 196)
    }
    ctx.restore()
  }
}
