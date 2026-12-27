/**
 * An analog clock face that fills its box.
 * @stability unstable
 * @since 0.0.1
 */

const quarters = [[12, 0, -33], [3, 37, 4], [6, 0, 41], [9, -37, 4]] as const

/**
 * `minutes` counts from midnight. Without `seconds` the dial has no second hand.
 * @internal
 */
export function Dial({ minutes, seconds, label }: { minutes: number; seconds?: number; label: string }) {
  const hands = [
    { angle: minutes / 2, path: "M0 4V-26", width: 5 },
    { angle: minutes * 6, path: "M0 6V-40", width: 3 }
  ]

  return (
    <svg viewBox="-60 -60 120 120" role="img" aria-label={label} className="size-full">
      <circle r={59} className="fill-panel/70 stroke-current/10" />
      {Array.from({ length: 60 }, (_, i) => (
        <path
          key={i}
          d={i % 5 ? "M0 -55v3" : "M0 -55v7"}
          transform={"rotate(" + i * 6 + ")"}
          stroke="currentColor"
          strokeLinecap="round"
          strokeWidth={i % 5 ? 1 : 2}
          opacity={i % 5 ? .3 : .9}
        />
      ))}
      {quarters.map(([hour, x, y]) => (
        <text key={hour} x={x} y={y} textAnchor="middle" fill="currentColor" fontSize={12} fontWeight={500}>
          {hour}
        </text>
      ))}
      {hands.map(({ angle, path, width }) => (
        <path
          key={width}
          transform={"rotate(" + angle % 360 + ")"}
          d={path}
          strokeWidth={width}
          strokeLinecap="round"
          stroke="currentColor"
        />
      ))}
      {seconds !== undefined && (
        <path
          transform={"rotate(" + seconds * 6 + ")"}
          d="M0 10V-51"
          strokeWidth={1.5}
          strokeLinecap="round"
          className="stroke-orange-500"
        />
      )}
      <circle r={3} className="fill-orange-500" />
      <circle r={1.2} className="fill-panel" />
    </svg>
  )
}
