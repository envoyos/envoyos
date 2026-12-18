/** Calendar geometry for the Console's date-based record layouts. */
export const scales = ["Year", "Quarter", "Month", "Week"] as const
export type Scale = typeof scales[number]

const day = 86_400_000
const widths = { Year: 3, Quarter: 11, Month: 32, Week: 136 }
const month = new Intl.DateTimeFormat(undefined, { month: "short" })
const weekday = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short" })
const shortDate = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" })
const hour = new Intl.DateTimeFormat(undefined, { hour: "numeric" })

// Each local calendar day gets the same width across daylight saving changes.
function position(date: Date) {
  const midnight = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
  return midnight / day + (date.getHours() * 60 + date.getMinutes()) / 1440
}

export function calendar(center: number, scale: Scale) {
  const width = widths[scale]
  const radius = Math.ceil(2400 / width)
  const origin = Math.floor(position(new Date(center))) - radius
  const offset = (date: Date) => (position(date) - origin) * width
  const ticks: Array<{ x: number; heading: string; label: string; line: boolean }> = []

  for (let index = 0; index < 2 * radius; index++) {
    const date = new Date(center)
    date.setHours(0, 0, 0, 0)
    date.setDate(date.getDate() + index - radius)
    const x = index * width
    const first = date.getDate() === 1
    const monday = date.getDay() === 1
    if (scale === "Week") {
      for (const h of [0, 12]) {
        date.setHours(h)
        ticks.push({
          x: x + h * width / 24,
          heading: h === 0 ? weekday.format(date) : "",
          label: hour.format(date),
          line: h === 0
        })
      }
    } else if (scale === "Year" || scale === "Quarter") {
      const heading = first ? month.format(date) + (date.getMonth() === 0 ? " " + date.getFullYear() : "") : ""
      const showDay = monday && (scale === "Quarter" || Math.floor((origin + index) / 7) % 2 === 0)
      if (first || showDay) ticks.push({ x, heading, label: showDay ? String(date.getDate()) : "", line: first })
    } else {
      ticks.push({ x, heading: monday ? shortDate.format(date) : "", label: String(date.getDate()), line: monday })
    }
  }

  return { ticks, offset, width: 2 * radius * width }
}
