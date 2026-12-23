/**
 * Line drawings for lifecycle states: setup, progress, failure and limits.
 * @stability unstable
 * @since 0.0.1
 */
import { Illustration, type IllustrationProps } from "../illustration.tsx"

function Target() {
  return (
    <>
      <circle cx="48" cy="48" r="32" />
      <circle cx="48" cy="48" r="39" strokeDasharray="1 5" />
    </>
  )
}
const rays = "M48 5v9M48 82v9M5 48h9M82 48h9M17 17l7 7M72 72l7 7M17 79l7-7M72 24l7-7"

/**
 * Welcome, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationWelcome(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <path d={rays} />
      <path d="M48 19Q50 45 77 48Q50 50 48 77Q46 51 19 48Q46 46 48 19ZM71 9v12M65 15h12M25 76v10M20 81h10" />
    </Illustration>
  )
}

/**
 * Setup, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationSetup(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <path d="M12 24h17m18 0h37M12 48h44m18 0h10M12 72h8m18 0h46" />
      {[[38, 24], [65, 48], [29, 72]].map(([x, y]) => (
        <g key={x}>
          <circle cx={x} cy={y} r="9" />
          <circle cx={x} cy={y} r="4" />
        </g>
      ))}
    </Illustration>
  )
}

/**
 * Migration, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationMigration(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <path d="M8 30 25 21l17 9-17 9ZM8 30v19l17 9 17-9V30M25 39v19M54 47l17-9 17 9-17 9ZM54 47v19l17 9 17-9V47M71 56v19M39 12q24-8 34 14l-13-3m13 3 2-13M57 84q-24 8-34-14l13 3m-13-3-2 13" />
    </Illustration>
  )
}

/**
 * Sync, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationSync(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <path d="M13 45a35 35 0 0 1 61-20l6 9m0-19v19H61M83 51a35 35 0 0 1-61 20l-6-9m0 19V62h19" />
      <circle cx="48" cy="48" r="17" strokeDasharray="2 5" />
      <path d="M40 48l6 6 10-12" />
    </Illustration>
  )
}

/**
 * Processing, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationProcessing(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => (
        <path key={i} d="M48 11v17" strokeWidth="3" transform={`rotate(${30 * i} 48 48)`} opacity={.16 + i * .075} />
      ))}
      <circle cx="48" cy="48" r="12" />
    </Illustration>
  )
}

/**
 * Complete, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationComplete(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <path d={rays} />
      <circle cx="48" cy="48" r="27" />
      <path d="M34 48l10 10 18-21" strokeWidth="3" />
      <path d="M8 27h6m-3-3v6M80 70h8m-4-4v8M29 7v5M65 84v5" />
    </Illustration>
  )
}

/**
 * Maintenance, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationMaintenance(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <path d="M80 14 64 30l2 8 8 2 14-14q4 24-20 25l-8-1-32 32q-7 7-14 0t0-14l32-32q-5-26 22-28ZM23 72h.1M40 30 24 14 13 10l-4 5 6 9 17 15M48 63l21 21q7 6 13 0t0-13L62 51M60 62l15 15" />
    </Illustration>
  )
}

/**
 * Offline, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationOffline(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <path
        d="M10 35Q22 25 29 25M43 21Q66 18 86 35M20 47Q29 39 40 38M56 38q11 0 20 9M32 59q16-12 32 0M13 11l70 74"
        strokeWidth="2"
      />
      <circle cx="48" cy="71" r="4" />
    </Illustration>
  )
}

/**
 * Paused, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationPaused(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <Target />
      <rect x="35" y="33" width="8" height="30" rx="2" />
      <rect x="53" y="33" width="8" height="30" rx="2" />
    </Illustration>
  )
}

/**
 * Failed, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationFailed(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <Target />
      <path d="M35 35l26 26M35 61l26-26" strokeWidth="3" />
    </Illustration>
  )
}

/**
 * Quota, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationQuota(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <path d="M12 68a40 40 0 1 1 72 0M21 64a30 30 0 1 1 54 0M48 57l22-27M17 76h62M27 83h42" />
      {[0, 30, 60, 90, 120, 150, 180].map((i) => <path key={i} d="M9 51h8" transform={`rotate(${i} 48 51)`} />)}
      <circle cx="48" cy="57" r="5" fill="var(--surface, var(--color-bg))" />
    </Illustration>
  )
}

/**
 * Billing, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationBilling(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <path d="M20 8h56v79l-9-7-9 7-10-7-10 7-9-7-9 7ZM30 19h36M30 29h17m9 0h10M30 39h12m14 0h10M30 49h17m9 0h10M30 61h36M49 69h17" />
    </Illustration>
  )
}
