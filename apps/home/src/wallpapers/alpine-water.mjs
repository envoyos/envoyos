/**
 * Staubbach Falls and the brook below the village bridge, in painting coordinates.
 * @stability unstable
 * @since 0.0.1
 */
const turn = Math.PI * 2

// The lower reaches fan out in perspective. Each bank pair bounds a channel between rocks.
const channels = [
  [[921, 939, 733], [918, 947, 743], [880, 930, 753], [852, 912, 764], [819, 879, 772], [828, 875, 782]],
  [[829, 905, 783], [862, 957, 795], [891, 980, 803], [875, 967, 813], [895, 976, 826], [927, 1023, 833]],
  [[918, 1072, 835], [907, 1102, 844], [943, 1043, 852], [959, 1022, 867], [973, 1046, 877]],
  [[965, 1115, 879], [935, 1178, 889], [915, 1212, 900], [1041, 1260, 915], [1090, 1234, 941]]
]

function currents() {
  return channels.flatMap((banks, reach) =>
    Array.from({ length: 38 + reach * 10 }, (_, i) => ({
      banks,
      lane: (i * .618) % 1,
      offset: (i * .3517) % 1,
      speed: (.29 + i % 7 * .016) / (1 + .12 * reach),
      size: .65 + reach * .41,
      foam: i % 4 !== 0
    }))
  )
}

function brook(ctx, t, flecks) {
  for (const { banks, lane, offset, speed, size, foam } of flecks) {
    const age = (t * speed + offset) % 1
    const step = age * (banks.length - 1)
    const i = Math.floor(step)
    const [left, right, y] = banks[i]
    const [nextLeft, nextRight, nextY] = banks[i + 1]
    const start = left + lane * (right - left)
    const end = nextLeft + lane * (nextRight - nextLeft)
    const x = start + (end - start) * (step - i) + size * Math.sin(16 * age + lane * turn)
    const surface = y + (nextY - y) * (step - i)
    const glint = Math.max(0, Math.sin(t * 4 + lane * 98 + age * 10)) ** 6

    ctx.globalAlpha = Math.sin(age * Math.PI) * (.3 + glint * .7)
    ctx.fillStyle = foam ? "#ffffff" : "#01658d"
    ctx.fillRect(x, surface, size * (1.6 + glint * 3), size * .65)
    if (glint > .65 && foam) ctx.fillRect(x + size * 2, surface - size, .7 * size, size * 2.8)
  }

  ctx.globalAlpha = 1
}

const ledges = [
  [826, 772, 48, 7],
  [891, 813, 54, 12],
  [919, 859, 38, 20],
  [980, 842, 47, 28],
  [1075, 849, 39, 16],
  [1148, 917, 96, 20]
]

function rapids(ctx, t) {
  ctx.lineCap = "round"
  for (const [x, y, width, drop] of ledges) {
    ctx.lineWidth = drop * .08
    for (let i = 0; i < 16; i++) {
      const phase = i * 2.4
      const age = (t * (1.35 + .15 * (i % 4)) + i * .617) % 1
      const lip = x + i * width / 16 + Math.sin(phase + t * 3) * 2
      const fall = y + Math.sin(phase) * 1.9
      const drift = x === 980 ? -9 : drop * .67
      const tail = Math.max(0, age - .29)

      ctx.globalAlpha = Math.sin(Math.PI * age) * .75
      ctx.strokeStyle = i % 4 ? "#faffff" : "#34849e"
      ctx.beginPath()
      ctx.moveTo(lip + drift * tail, fall + drop * tail * tail)
      ctx.lineTo(lip + drift * age, fall + drop * age * age)
      ctx.stroke()

      ctx.fillStyle = "#ffffff"
      ctx.beginPath()
      ctx.arc(lip + drift + age * 7, fall + drop - 13 * age * (1 - age), drop * .072, 0, turn)
      ctx.fill()
    }
  }

  ctx.globalAlpha = 1
}

function plume(t, lane) {
  // Horizontal speed at the lip gives way to gravity and a crosswind in the spray.
  return 1434 - 23 * (1 - Math.exp(-9 * t)) - 8 * t ** 3 + lane * (2 + t * t * 10)
}

function cascade(ctx, seconds, vapor) {
  ctx.lineCap = "round"
  for (let i = 0; i < 84; i++) {
    const lane = Math.sin(i * 48)
    const age = (seconds / (7.95 + (i % 5) * .27) + .618 * i) % 1
    const tail = Math.max(0, age - .06)
    const gust = age ** 2 * 4 * Math.sin(seconds * 1.85 + i * 3)
    const x = plume(age, lane) + gust
    const y = 89 + 348 * age * age

    ctx.strokeStyle = i % 3 ? "#ffffff" : "#648cbb"
    ctx.globalAlpha = (.34 + .13 * age) * Math.min(1, (1 - age) * 9, age * 12)
    ctx.lineWidth = .6 + age * (1 + i % 2)
    ctx.beginPath()
    ctx.moveTo(plume(tail, lane) + gust, 89 + 348 * tail * tail)
    ctx.quadraticCurveTo(x - gust * .6, 89 + 348 * age * tail, x, y)
    ctx.stroke()
    ctx.globalAlpha *= .45
    ctx.lineWidth += 2.2
    ctx.stroke()
  }

  for (let i = 0; i < 21; i++) {
    const age = (seconds * .118 + i * .618) % 1
    const x = 1406 - age * 72 + 9 * Math.cos(i * 4)
    const y = 434 - age * (20 + (i % 6) * 7) + 4 * Math.sin(age * 12 + i)
    const r = 13 + age * 26

    ctx.globalAlpha = Math.sin(age * Math.PI) * .32
    ctx.drawImage(vapor, x - r, y - r, r * 2, r * 2)
  }

  ctx.globalAlpha = 1
}

/** @internal */
export function prepareWater(vapor) {
  const flecks = currents()

  return (ctx, seconds, disabled) => {
    if (!disabled.has("Waterfall")) cascade(ctx, seconds, vapor)
    if (!disabled.has("Stream")) {
      brook(ctx, seconds, flecks)
      rapids(ctx, seconds)
    }
  }
}
