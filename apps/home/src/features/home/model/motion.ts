import type { Layer } from "./gallery.ts"

type Surface = CanvasRenderingContext2D

// Coordinate space of the Alpine glow composition. Scale once for the display surface.
function smoke(c: Surface, t: number) {
  for (let i = 0; i < 45; i++) {
    const age = (i / 45 + t * .145) % 1
    const x = 793 + age * 45 + Math.sin(age * 11 - t * 1.32) * age * 11
    const y = 297 - age * 62
    const radius = 2 + age * 11
    const gradient = c.createRadialGradient(x, y, 0, x, y, radius)
    gradient.addColorStop(0, "#fff1d2")
    gradient.addColorStop(1, "#fff1d200")
    c.globalAlpha = (1 - age) ** 1.4 * .25
    c.fillStyle = gradient
    c.fillRect(x - radius, y - radius, radius * 2, radius * 2)
  }
}

function hearth(c: Surface, t: number) {
  const glow = c.createRadialGradient(764, 340, 0, 764, 340, 17)
  glow.addColorStop(0, "#ffef98")
  glow.addColorStop(1, "#ff953400")
  c.globalAlpha = .34 + .12 * Math.sin(t * 3) + .06 * Math.sin(t * 7)
  c.fillStyle = glow
  c.fillRect(747, 323, 34, 34)
  c.translate(35, 1)
  c.fillRect(747, 323, 34, 34)
  c.translate(-35, -1)
}

function curtains(c: Surface, t: number) {
  const light = c.createLinearGradient(0, 0, 0, 124)
  light.addColorStop(0, "#51ebff00")
  light.addColorStop(.74, "#68ffbc")
  light.addColorStop(1, "#61ffba00")
  c.fillStyle = light
  for (let x = 0; x < 900; x += 3) {
    const y = 16 + 46 * Math.sin(x * .01 + t * .22) + 12 * Math.cos(x * .028 + t * .74)
    c.globalAlpha = .16 + .09 * Math.sin(x * .032 + t) + .03 * Math.cos(x * .4 + t * 1.1)
    c.translate(x, y)
    c.fillRect(0, 0, 3, 124)
    c.translate(-x, -y)
  }
}

function flock(c: Surface, t: number) {
  c.strokeStyle = "#201831"
  c.lineCap = "round"
  for (let i = 0; i < 7; i++) {
    const distance = (t * 19 + 580) % 1090
    const x = distance - 40 - i * 16
    const y = 96 + Math.sin(t * .36 + i * .16) * 11 + (i % 2 ? 1 : -1) * i * 6
    const size = 4.4 + Math.cos(i * 17) * 1.1
    const lift = Math.sin(t * 6.4 + i * 1.1) * .65 - .15
    c.lineWidth = 1.15
    c.globalAlpha = .84
    c.beginPath()
    for (const side of [-1, 1]) {
      c.moveTo(x, y)
      c.quadraticCurveTo(x + side * size * .36, y - size * .68, x + side * size, y + lift * size)
    }
    c.stroke()
  }
}

function pines(c: Surface, t: number) {
  for (const [x, y, h] of [[37, 156, 230], [100, 239, 122], [852, 227, 126], [163, 371, 76], [675, 286, 66]]) {
    const wind = Math.sin(t * 1.44 + x) * 1.6 + Math.sin(t * .67) * 1.2
    c.fillStyle = x < 200 ? "#0c1430" : "#111d3e"
    for (let k = 0; k < 48; k++) {
      const side = k % 2 ? 1 : -1
      const level = k / 48
      const sy = y + level * h * .81
      const sx = x + wind * (1 - level) ** 2 * h / 160
      const length = (.025 + level * .23) * h * (.8 + .19 * Math.cos(k * 15))
      c.beginPath()
      c.moveTo(sx, sy)
      for (let j = 1; j <= 12; j++) {
        const fraction = j / 12
        c.lineTo(
          sx + side * length * fraction,
          sy + length * (fraction * .5 + (j % 2 ? .11 : -.07)) + Math.sin(t * 2 + k) * fraction * 1.3
        )
      }
      c.lineTo(sx, sy + length * .64)
      c.fill()
    }
  }
}

function reflections(c: Surface, t: number, alpine: boolean) {
  for (let i = 0; i < 155; i++) {
    const depth = (i * .618034) % 1
    const y = (alpine ? 344 : 376) + depth * (alpine ? 111 : 120)
    const center = alpine ? (i % 4 === 0 ? 760 : 278) : 450
    const range = alpine ? (center === 760 ? 52 : 75) : 395
    const x = center + Math.sin(i * 89) * range + Math.sin(t * .8 + i) * 5
    if (alpine && center === 760 && y < 388) continue
    c.globalAlpha = (.5 + .5 * Math.sin(i * 11 + t * 2.7)) ** 3 * (alpine ? .66 : .24)
    c.fillStyle = alpine ? "#fff1b2" : "#fff9ef"
    c.fillRect(x, y, (3 + depth * 13) * (.7 + .3 * Math.cos(i + t)), .6 + depth * .7)
  }
}

function sparks(c: Surface, t: number, stars: boolean, space: boolean) {
  for (let i = 0; i < (stars ? 110 : 31); i++) {
    const x = (i * 343.9) % 900 + (stars ? 0 : Math.sin(i + t * .51) * 16)
    const y = stars ? i * 119.1 % (space ? 506 : 165) : 326 + i * 59.12 % 154 + Math.cos(i + t * .61) * 9
    c.globalAlpha = (.5 + .5 * Math.sin(i * 33 + t * (1 + i % 4 * .32))) ** 3 * .84
    c.fillStyle = stars ? "#ecf7ff" : "#fff6ad"
    if (!stars) {
      c.globalAlpha *= .11
      c.beginPath()
      c.arc(x, y, 4, 0, Math.PI * 2)
      c.fill()
      c.globalAlpha *= 9
    }
    c.fillRect(x, y, stars ? 1 : 1.6, stars ? 1 : 1.6)
  }
}

function meteor(c: Surface, t: number) {
  const cycle = Math.floor(t / 11)
  const phase = t % 11
  if (phase > 1.2) return
  const x = 160 + (cycle * 257) % 570 - phase * 135
  const y = 16 + cycle * 93 % 85 + phase * 66
  const trail = c.createLinearGradient(x, y, x + 69, y - 34)
  trail.addColorStop(0, "#fff")
  trail.addColorStop(1, "#eefaff00")
  c.globalAlpha = Math.sin(phase * Math.PI / 1.2) * .85
  c.strokeStyle = trail
  c.lineWidth = 1
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(x + 69, y - 34)
  c.stroke()
}

function weather(c: Surface, t: number, snow: boolean) {
  c.fillStyle = "#fff"
  for (let i = 0; i < 215; i++) {
    const size = .45 + i % 6 * .24
    const x = (i * 127.33 + Math.sin(i + t * .76) * size * 6 + 900 - t * (snow ? 4 : 47) % 900) % 900
    const y = (i * 139.31 + t * size * (snow ? 18 : 320)) % 510
    c.globalAlpha = .25 + size * .23
    if (snow) {
      c.beginPath()
      c.arc(x, y, size, 0, Math.PI * 2)
      c.fill()
    } else {
      c.fillRect(x + y * -.12 + 60, y, .6, size * 8)
    }
  }
}

/** @internal */
export function drawScene(c: Surface, name: string, layers: ReadonlyArray<Layer>, t: number) {
  c.clearRect(0, 0, c.canvas.width, c.canvas.height)
  c.save()
  c.scale(c.canvas.width / 900, c.canvas.height / 506)
  for (const layer of layers) {
    c.globalAlpha = 1
    switch (layer) {
      case "Curtains":
        curtains(c, t)
        break
      case "Hearth":
        hearth(c, t)
        break
      case "Pines":
        pines(c, t)
        break
      case "Smoke":
        smoke(c, t)
        break
      case "Birds":
        flock(c, t)
        break
      case "Reflections":
        reflections(c, t, name === "Alpine glow")
        break
      case "Stars":
        sparks(c, t, true, !["Aurora", "Outrun"].includes(name))
        break
      case "Fireflies":
        sparks(c, t, false, false)
        break
      case "Meteors":
        meteor(c, t)
        break
      case "Snow":
      case "Rain":
        weather(c, t, layer === "Snow")
        break
    }
  }
  c.restore()
}
