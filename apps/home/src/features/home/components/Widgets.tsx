/**
 * Calendar and desktop clock share the installation's time zone.
 * @stability unstable
 * @since 0.0.1
 */
import { Glass } from "@envoyos/glass-ui"
import { installation } from "@envoyos/react/Branding"
import { useNow } from "@envoyos/react/Browser"
import { useState } from "react"
import type { Panel } from "./DesktopMenu.tsx"

const zone = { timeZone: installation?.timeZone }
const locale = installation?.locale
const weekday = new Intl.DateTimeFormat(locale, { weekday: "short" })
const clock = new Intl.DateTimeFormat(locale, { ...zone, hour: "numeric", minute: "2-digit" })

/** @internal */
export function DesktopWidgets({ show, counts }: { show: (name: Panel) => void; counts: Array<number> | null }) {
  const now = useNow(30000)
  const [month = 1, day, year = 2000] = now.toLocaleDateString("en-US", zone).split("/").map(Number)
  const first = new Date(year, month - 1, 1).getDay()
  return (
    <div className="desk-widgets">
      <Glass
        className="desk-widget"
        radius={24}
        tint="var(--widget)"
        blur={24}
        bevel={7}
        fallback="var(--color-popover)"
      >
        <button aria-label="Open month" onClick={() => show("Calendar")}>
          <strong>{now.toLocaleDateString(locale, { ...zone, month: "long" })}</strong>
          <span className="widget-month">
            {Array.from({ length: 7 }, (_, i) => (
              <b key={i}>{new Date(2024, 0, i + 7).toLocaleDateString(locale, { weekday: "narrow" })}</b>
            ))}
            {Array.from({ length: new Date(year, month, 0).getDate() }, (_, i) => (
              <span
                key={i}
                style={i === 0 ? { gridColumnStart: first + 1 } : undefined}
                aria-current={day === i + 1 ? "date" : undefined}
              >
                {i + 1}
              </span>
            ))}
          </span>
        </button>
      </Glass>
      {counts && (
        <Glass
          className="desk-widget"
          radius={24}
          tint="var(--widget)"
          blur={24}
          bevel={7}
          fallback="var(--color-popover)"
        >
          <button aria-label="Open activity summary" onClick={() => show("Activity")}>
            <strong>Activity</strong>
            {["Unread", "Approvals", "Runs"].map((title, i) => (
              <span key={title} className="widget-stat">
                <i />
                {title}
                <b>{counts[i]}</b>
              </span>
            ))}
          </button>
        </Glass>
      )}
    </div>
  )
}

/** @internal */
export function Calendar() {
  const now = useNow(30000)
  const [offset, setOffset] = useState(0)
  const [month = 1, day, year = 2000] = now.toLocaleDateString("en-US", zone).split("/").map(Number)
  const start = new Date(year, month - 1 + offset, 1)
  const count = new Date(year, month + offset, 0).getDate()
  const label = start.toLocaleDateString(locale, { month: "long", year: "numeric" })

  return (
    <section className="month-tile" aria-label={label}>
      <header className="flex items-center">
        <h2 aria-live="polite" className="mr-auto text-lg font-semibold">{label}</h2>
        <button aria-label="Previous month" onClick={() => setOffset(offset - 1)}>‹</button>
        <button onClick={() => setOffset(0)}>Today</button>
        <button aria-label="Next month" onClick={() => setOffset(offset + 1)}>›</button>
      </header>
      <div className="month-grid">
        {Array.from({ length: 7 }, (_, i) => <strong key={i}>{weekday.format(new Date(2024, 0, 7 + i))}</strong>)}
        {Array.from({ length: count }, (_, i) => (
          <span
            key={i}
            style={i === 0 ? { gridColumnStart: start.getDay() + 1 } : undefined}
            aria-current={!offset && day === i + 1 ? "date" : undefined}
          >
            {i + 1}
          </span>
        ))}
      </div>
    </section>
  )
}

/** @internal */
export function MenuTime() {
  const now = useNow(10000)

  return (
    <time dateTime={now.toISOString()}>
      <span>{now.toLocaleDateString(locale, { ...zone, weekday: "short", month: "short", day: "numeric" })}</span>{" "}
      {clock.format(now)}
    </time>
  )
}

/** @internal */
export function CalendarIcon() {
  const now = useNow(30000)

  return (
    <span className="calendar-icon" aria-hidden>
      <span>{now.toLocaleDateString(locale, { ...zone, weekday: "short" })}</span>
      <strong>{now.toLocaleDateString(locale, { ...zone, day: "numeric" })}</strong>
    </span>
  )
}
