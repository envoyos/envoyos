/**
 * Desktop time and calendar in the installation's time zone.
 * @stability unstable
 * @since 0.0.1
 */
import { installation } from "@envoyos/react/Branding"
import { useNow } from "@envoyos/react/Browser"
import { useState } from "react"

const zone = { timeZone: installation?.timeZone }
const clock = new Intl.DateTimeFormat("en-GB", {
  ...zone,
  hourCycle: "h23",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit"
})

function Clock() {
  const now = useNow(1000)
  const [hour = 0, minute = 0, second = 0] = clock.format(now).split(":").map(Number)

  return (
    <svg viewBox="0 0 160 160" role="img" aria-label={clock.format(now)} className="clock-face">
      {Array.from({ length: 60 }, (_, i) => (
        <line
          key={i}
          transform={"rotate(" + i * 6 + " 80 80)"}
          x1="80"
          x2="80"
          y1="8"
          y2={i % 5 ? 12 : 16}
          stroke="currentColor"
          opacity={i % 5 ? 0.5 : 1}
          strokeWidth={i % 5 ? 1 : 2}
        />
      ))}
      {Array.from({ length: 12 }, (_, i) => (
        <text
          key={i}
          x={80 + 53 * Math.sin(i * Math.PI / 6)}
          y={85 - 53 * Math.cos(i * Math.PI / 6)}
          textAnchor="middle"
          fill="currentColor"
          fontSize="16"
          fontWeight="500"
        >
          {i || 12}
        </text>
      ))}
      <g stroke="currentColor" strokeLinecap="round">
        <path d="M80 84V46" strokeWidth="6" transform={"rotate(" + (hour * 30 + minute / 2) + " 80 80)"} />
        <path d="M80 84V19" strokeWidth="4" transform={"rotate(" + (minute * 6 + second / 10) + " 80 80)"} />
        <circle cx="80" cy="80" r="4" fill="currentColor" />
        <path d="M80 94V12" stroke="#ff982a" strokeWidth="1.6" transform={"rotate(" + second * 6 + " 80 80)"} />
        <circle cx="80" cy="80" r="2.8" stroke="#ff982a" strokeWidth="2" fill="#252525" />
      </g>
    </svg>
  )
}

/** @internal */
export function Widgets() {
  const now = useNow(30000)
  const [offset, setOffset] = useState(0)
  const [month = 1, day, year = 2000] = now.toLocaleDateString("en-US", zone).split("/").map(Number)
  const start = new Date(year, month - 1 + offset, 1)
  const count = new Date(year, month + offset, 0).getDate()
  const label = start.toLocaleDateString(installation?.locale, { month: "long", year: "numeric" })
  const week = new Intl.DateTimeFormat(installation?.locale, { weekday: "narrow" })

  return (
    <div className="desk-widgets">
      <div className="glass clock-tile">
        <Clock />
      </div>
      <section className="glass month-tile" aria-label={label}>
        <header className="flex items-center">
          <button onClick={() => setOffset(0)} title="Today" className="mr-auto min-w-0 truncate font-semibold">
            {start.toLocaleDateString(installation?.locale, { month: offset ? "short" : "long" })}{" "}
            {offset !== 0 && start.getFullYear()}
          </button>
          {[-1, 1].map((step) => (
            <button
              key={step}
              className="month-step"
              aria-label={step < 0 ? "Previous month" : "Next month"}
              onClick={() => setOffset(offset + step)}
            >
              {step < 0 ? "‹" : "›"}
            </button>
          ))}
        </header>
        <div className="month-grid">
          {Array.from({ length: 7 }, (_, i) => <strong key={i}>{week.format(new Date(2024, 0, 7 + i))}</strong>)}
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
    </div>
  )
}

/** @internal */
export function MenuTime() {
  const now = useNow(10000)

  return (
    <time dateTime={now.toISOString()}>
      {now.toLocaleDateString(installation?.locale, {
        ...zone,
        weekday: "short",
        month: "short",
        day: "numeric"
      })}　{now.toLocaleTimeString(installation?.locale, { ...zone, hour: "numeric", minute: "2-digit" })}
    </time>
  )
}
