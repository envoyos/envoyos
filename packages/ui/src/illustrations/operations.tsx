/**
 * Line drawings for operations: monitoring, incidents, schedules and releases.
 * @stability unstable
 * @since 0.0.1
 */
import { Illustration, type IllustrationProps } from "../illustration.tsx"

function Face() {
  return <circle cx="48" cy="48" r="36" />
}

function Pane() {
  return (
    <>
      <rect x="8" y="13" width="80" height="69" rx="8" />
      <path d="M8 28h80M17 21h1m6 0h1m6 0h1" />
    </>
  )
}

/**
 * Monitoring, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationMonitoring(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <Pane />
      <path d="M15 55h13l7-11 7 24 9-33 7 26 6-10 6 4h11" />
      <path d="M17 39h63M17 70h63" strokeDasharray="2 4" opacity=".5" />
    </Illustration>
  )
}

/**
 * Metrics, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationMetrics(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <Face />
      <circle cx="48" cy="48" r="29" strokeDasharray="1 6.6" />
      <path d="M49 52 68 25 44 46a4 4 0 1 0 5 6ZM33 64h30M40 70h16" />
      <path d="M19 48a29 29 0 0 1 29-29" strokeWidth="3" />
    </Illustration>
  )
}

/**
 * Traces, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationTraces(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <path d="M11 13h74v10H11ZM24 33h46v10H24ZM37 53h23v10H37ZM65 53h19v10H65ZM24 73h51v10H24Z" />
      <path d="M16 23v55h8M16 38h8M30 43v15h7M48 43v6h26v4" strokeDasharray="2 3" />
    </Illustration>
  )
}

/**
 * Alerts, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationAlerts(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <path d="M18 66q8-9 8-22V34a22 22 0 0 1 44 0v10q0 13 8 22Z M38 72a10 10 0 0 0 20 0M33 36q0-13 12-16" />
      {[0, 1].map((i) => (
        <path key={i} transform={i ? "translate(96 0) scale(-1 1)" : undefined} d="M20 15Q10 24 13 39M15 8Q2 20 6 41" />
      ))}
    </Illustration>
  )
}

/**
 * Incidents, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationIncidents(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <path d="M9 69 41 13q7-11 14 0l32 56q6 11-7 11H16Q3 80 9 69ZM17 72 48 18l31 54Z" />
      <path d="M48 37v17m0 9v1" strokeWidth="4" />
    </Illustration>
  )
}

/**
 * Uptime, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationUptime(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <Face />
      <circle cx="48" cy="48" r="42" strokeDasharray="1 5" />
      <path d="M30 48l12 12 24-25" strokeWidth="3" />
      <path d="M48 18a30 30 0 0 1 30 30M48 78a30 30 0 0 1-30-30" />
    </Illustration>
  )
}

/**
 * Latency, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationLatency(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <circle cx="51" cy="54" r="31" />
      <path d="M46 23V13h10v10M39 9h24v4H39ZM74 31l6-7 5 5-6 7M51 31v5m22 18h-5M51 77v-5M51 54 36 39M8 36h12M4 46h12M8 56h7" />
      <circle cx="51" cy="54" r="3" />
    </Illustration>
  )
}

/**
 * Events, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationEvents(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <path d="M8 47h80M22 47V23M47 47v25M74 47V23" strokeDasharray="3 3" />
      {[22, 47, 74].map((x) => <circle key={x} cx={x} cy="47" r="5" fill="var(--surface, var(--color-bg))" />)}
      <rect x="8" y="9" width="28" height="15" rx="4" />
      <rect x="60" y="9" width="28" height="15" rx="4" />
      <rect x="33" y="71" width="28" height="15" rx="4" />
      <path d="M15 16h14m38 0h14M40 78h14" />
    </Illustration>
  )
}

/**
 * Schedules, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationSchedules(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <Face />
      <path d="M48 24v24l17 10M48 17v2M17 48h2M48 79v-2M79 48h-2" />
      <path d="M12 27A42 42 0 0 1 83 24M82 12l1 12-12-1M84 69A42 42 0 0 1 13 72M14 84l-1-12 12 1" />
    </Illustration>
  )
}

/**
 * Releases, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationReleases(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <path d="M26 55Q50 9 85 10 85 45 40 69ZM32 43Q15 41 9 61l20-3m11 8-4 20q20-6 17-24M59 17l18 18M24 62 10 76m19-9L9 87m25-15L20 86" />
      <circle cx="58" cy="37" r="8" />
    </Illustration>
  )
}

/**
 * Rollback, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationRollback(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <path d="M11 46A37 37 0 1 1 25 77M11 25v21h21M48 25v24l-14 9" />
      <path d="M20 55a29 29 0 1 0 7-28" strokeDasharray="2 5" />
    </Illustration>
  )
}

/**
 * Builds, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationBuilds(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <path d="M10 29 48 9l38 20-38 20ZM10 29v37l38 21 38-21V29M48 49v38M31 18l38 20v19l-10 6V44L22 24M20 54l16 9M20 61l9 5" />
    </Illustration>
  )
}
