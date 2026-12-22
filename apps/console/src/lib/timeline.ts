/** Calendar geometry for the Console's date-based record layouts. */
import type { Format } from "@envoyos/ui/format"

export const scales = ["Year", "Quarter", "Month", "Week"] as const
export type Scale = typeof scales[number]

const day = 86_400_000
const widths = { Year: 3, Quarter: 11, Month: 32, Week: 136 }

// Each local calendar day gets the same width across daylight saving changes.
function position(date: Date) {
  const midnight = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
  return midnight / day + (date.getHours() * 60 + date.getMinutes()) / 1440
}

/**
 * The axis ticks and row offsets of a timeline centred on `center`, labelled on the owner's clock.
 * @stability unstable
 * @category presentation
 * @since 0.0.1
 */
export function calendar(center: number, scale: Scale, format: Format) {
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
          heading: h === 0 ? format.date(date, { weekday: true }) : "",
          label: format.clock(h * 60, { hourOnly: true }),
          line: h === 0
        })
      }
    } else if (scale === "Year" || scale === "Quarter") {
      const heading = first ? format.month(date, { width: "short", year: date.getMonth() === 0 }) : ""
      const showDay = monday && (scale === "Quarter" || Math.floor((origin + index) / 7) % 2 === 0)
      if (first || showDay) ticks.push({ x, heading, label: showDay ? String(date.getDate()) : "", line: first })
    } else {
      ticks.push({ x, heading: monday ? format.date(date) : "", label: String(date.getDate()), line: monday })
    }
  }

  return { ticks, offset, width: 2 * radius * width }
}
