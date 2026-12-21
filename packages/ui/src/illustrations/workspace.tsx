/**
 * Line drawings for workspace content: projects, documents, storage, activity and tools.
 * @stability unstable
 * @since 0.0.1
 */
import { Illustration, type IllustrationProps } from "../illustration.tsx"

const block =
  "M-14-6Q-14-9-11-10L-3-14Q0-15 3-14L11-10Q14-9 14-6V6Q14 9 11 10L3 14Q0 15-3 14L-11 10Q-14 9-14 6Z M-13-8L0-1L13-8M0-1V14"
const sheet = "M29 10L62 14Q64 14 66 16L78 29Q80 31 80 34V67Q80 72 75 71L29 66Q24 65 24 60V15Q24 9 29 10Z"
const layer = "M11 47L43 32Q48 30 53 32L85 47Q90 50 85 53L53 68Q48 70 43 68L11 53Q6 50 11 47Z"
const disk = "M16 29A32 15 0 1 1 80 29A32 15 0 1 1 16 29ZM16 29V39A32 15 0 0 0 80 39V29M30 46l4 1"
const tray =
  "M10 42L24 18Q26 15 31 15H65Q70 15 72 18L86 42V60Q86 66 80 66H16Q10 66 10 60ZM11 42H32Q35 42 36 45C38 55 58 55 60 45Q61 42 64 42H85"

/**
 * Projects, drawn on the `Illustration` frame.
 * @category illustrations
 * @stability unstable
 * @since 0.0.1
 */
export function IllustrationProjects(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      {[[31, 30], [62, 23], [31, 60], [62, 54], [46, 71], [46, 41]].map(([x, y], index) => (
        <path
          key={index}
          d={block}
          transform={`translate(${x} ${y})`}
          stroke="currentColor"
          strokeOpacity={index === 1 ? .96 : .62}
          fill="var(--surface, var(--color-bg))"
        />
      ))}
    </Illustration>
  )
}

/**
 * Documents, drawn on the `Illustration` frame.
 * @category illustrations
 * @stability unstable
 * @since 0.0.1
 */
export function IllustrationDocuments(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      {[-16, -11, -6, 0].map((x) => (
        <path
          key={x}
          d={sheet}
          transform={`translate(${x} ${-x})`}
          fill="var(--surface, var(--color-bg))"
          opacity={1 + x / 21}
        />
      ))}
      <path d="M36 30l32 4M36 38l32 4M36 46l32 4M36 54l17 2" />
    </Illustration>
  )
}

/**
 * Views, drawn on the `Illustration` frame.
 * @category illustrations
 * @stability unstable
 * @since 0.0.1
 */
export function IllustrationViews(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      {[15, 10, 5, 0].map((y) => (
        <path
          key={y}
          d={layer}
          transform={`translate(0 ${y})`}
          fill="var(--surface, var(--color-bg))"
          opacity={1 - y / 23}
        />
      ))}
      <path
        d="M14 49 34 16Q35 14 38 13L73 7Q78 6 76 10L55 43Q54 45 51 46L17 52Q12 53 14 49ZM14 52Q14 57 19 56L53 50Q57 49 59 45L78 14Q79 10 76 8"
        fill="var(--surface, var(--color-bg))"
      />
    </Illustration>
  )
}

/**
 * Storage, drawn on the `Illustration` frame.
 * @category illustrations
 * @stability unstable
 * @since 0.0.1
 */
export function IllustrationStorage(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      {[29, 15, 0].map((y) => (
        <path key={y} transform={`translate(0 ${y})`} d={disk} fill="var(--surface, var(--color-bg))" />
      ))}
      <ellipse cx="48" cy="29" rx="25" ry="10" />
    </Illustration>
  )
}

/**
 * Inbox, drawn on the `Illustration` frame.
 * @category illustrations
 * @stability unstable
 * @since 0.0.1
 */
export function IllustrationInbox(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      {[15, 10, 5, 0].map((y) => (
        <path key={y} d={tray} transform={`translate(0 ${y})`} fill="var(--surface, var(--color-bg))" />
      ))}
      <path d="M27 33h42M30 27h36" opacity=".55" />
    </Illustration>
  )
}

/**
 * Activity, drawn on the `Illustration` frame.
 * @category illustrations
 * @stability unstable
 * @since 0.0.1
 */
export function IllustrationActivity(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      {[0, 6, 12, 18, 24].map((y) => (
        <path
          key={y}
          transform={`translate(0 ${y})`}
          opacity={1 - y / 32}
          d="M6 42H21L27 32L35 55L46 10L57 66L66 30L72 42H90"
        />
      ))}
    </Illustration>
  )
}

/**
 * Search, drawn on the `Illustration` frame.
 * @category illustrations
 * @stability unstable
 * @since 0.0.1
 */
export function IllustrationSearch(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      {[8, 4, 0].map((x) => <circle key={x} cx={40 - x} cy={37 + x} r="27" fill="var(--surface, var(--color-bg))" />)}
      <path d="M23 35A18 18 0 0 1 39 20M61 54L84 77Q89 83 83 87Q80 89 76 85L53 61M62 63L80 81" />
    </Illustration>
  )
}

/**
 * Deployments, drawn on the `Illustration` frame.
 * @category illustrations
 * @stability unstable
 * @since 0.0.1
 */
export function IllustrationDeployments(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <path d={layer} transform="translate(0 16)" />
      <path d={layer} transform="translate(0 10)" fill="var(--surface, var(--color-bg))" />
      <path
        d="M23 46V35L48 9L73 35V46L56 29V61L48 66L40 61V29ZM48 66V24M24 45L48 21L72 45"
        fill="var(--surface, var(--color-bg))"
      />
    </Illustration>
  )
}

/**
 * Workflows, drawn on the `Illustration` frame.
 * @category illustrations
 * @stability unstable
 * @since 0.0.1
 */
export function IllustrationWorkflows(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <path d="M34 26H55Q68 26 68 39V58M28 39V56Q28 70 43 70H59" strokeDasharray="3 4" />
      <path d={block} transform="translate(27 24)" />
      <path d={block} transform="translate(68 70)" />
      <path d="M64 49L68 54L72 49M47 66L52 70L47 74" />
    </Illustration>
  )
}

/**
 * Access, drawn on the `Illustration` frame.
 * @category illustrations
 * @stability unstable
 * @since 0.0.1
 */
export function IllustrationAccess(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <path d="M25 41V30A23 23 0 0 1 71 30V41M32 41V30A16 16 0 0 1 64 30V41" />
      <rect x="17" y="41" width="62" height="39" rx="10" />
      <path d="M17 69V75Q17 86 28 86H68Q79 86 79 75V69M45 62a6 6 0 1 1 6 0v7h-6Z" />
    </Illustration>
  )
}

/**
 * Logs, drawn on the `Illustration` frame.
 * @category illustrations
 * @stability unstable
 * @since 0.0.1
 */
export function IllustrationLogs(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      {[58, 36, 14].map((y) => (
        <g key={y} transform={`translate(0 ${y})`}>
          <rect x="10" width="76" height="19" rx="5" />
          <circle cx="21" cy="9.5" r="3" />
          <path d="M32 9.5h29m7 0h7" />
        </g>
      ))}
    </Illustration>
  )
}

/**
 * Connections, drawn on the `Illustration` frame.
 * @category illustrations
 * @stability unstable
 * @since 0.0.1
 */
export function IllustrationConnections(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <path d="M6 84L28 62M10 88L32 66M20 51L43 74M23 54L30 47L46 63L39 70M28 45L48 65M35 50L44 41M43 58L52 49M90 12L68 34M86 8L64 30M76 45L53 22M73 42L66 49L50 33L57 26M68 51L48 31M61 46L52 55M53 38L44 47M23 54Q15 74 39 70M73 42Q81 22 57 26" />
      <path d="M22 22L30 30M36 13L39 23M13 36L23 39M74 74L66 66M60 83L57 73M83 60L73 57" opacity=".55" />
    </Illustration>
  )
}

/**
 * Analytics, drawn on the `Illustration` frame.
 * @category illustrations
 * @stability unstable
 * @since 0.0.1
 */
export function IllustrationAnalytics(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      {[[12, 42], [33, 26], [54, 36], [75, 10]].map(([x = 0, y = 0]) => (
        <path key={x} d={`M${x} ${y}l6 -3 9 4v${73 - y}l-6 4 -9 -4Z m0 0l9 4 6 -3M${x + 9} ${y + 4}V80`} />
      ))}
    </Illustration>
  )
}

/**
 * Backups, drawn on the `Illustration` frame.
 * @category illustrations
 * @stability unstable
 * @since 0.0.1
 */
export function IllustrationBackups(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      {[12, 6, 0].map((y) => (
        <path
          key={y}
          transform={`translate(0 ${y})`}
          d="M26 64C3 64 3 33 23 31C28 4 67 4 72 35C91 34 94 64 73 64Z"
          fill="var(--surface, var(--color-bg))"
        />
      ))}
      <path d="M48 54V26M37 37L48 26L59 37" />
    </Illustration>
  )
}

/**
 * Calendar, drawn on the `Illustration` frame.
 * @category illustrations
 * @stability unstable
 * @since 0.0.1
 */
export function IllustrationCalendar(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <rect x="13" y="18" width="70" height="60" rx="9" />
      <path d="M13 33H83M29 11V24M67 11V24M13 68V76Q13 84 23 84H73Q83 84 83 76V68" />
      {[44, 56, 68].map((y) => <path key={y} d={`M25 ${y}h4m10 0h4m10 0h4m10 0h4`} strokeWidth="3" />)}
    </Illustration>
  )
}

/**
 * Terminal, drawn on the `Illustration` frame.
 * @category illustrations
 * @stability unstable
 * @since 0.0.1
 */
export function IllustrationTerminal(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <rect x="8" y="16" width="80" height="58" rx="9" />
      <path d="M8 31H88M18 24H19M25 24H26M32 24H33M22 42L33 51L22 60M42 60H59M8 64V71Q8 81 19 81H77Q88 81 88 71V64" />
    </Illustration>
  )
}
