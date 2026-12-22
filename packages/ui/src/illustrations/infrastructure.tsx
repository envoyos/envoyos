/**
 * Line drawings for infrastructure: servers, networks, storage and regions.
 * @stability unstable
 * @since 0.0.1
 */
import { Illustration, type IllustrationProps } from "../illustration.tsx"

const rack = "M12 16h72v16H12zM17 24h3m5 0h3m20 0h29"
const plate = "M9 42l39-19 39 19-39 19zM9 42v8l39 19 39-19v-8M48 61v8"
const pins = "M27 8v10M37 8v10M48 8v10M59 8v10M69 8v10M28 78v10M38 78v10M48 78v10M58 78v10M68 78v10"
const node = "M-13-7 0-14 13-7V7L0 14-13 7ZM-13-7 0 0 13-7M0 0V14"

/**
 * Servers, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationServers(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <path d="M8 14Q8 10 12 10H84Q88 10 88 14V78Q88 82 84 82H12Q8 82 8 78ZM17 82v5h12v-5m38 0v5h12v-5" />
      {[0, 22, 44].map((y) => <path key={y} transform={`translate(0 ${y})`} d={rack} />)}
    </Illustration>
  )
}

/**
 * Compute, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationCompute(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <path d={pins} />
      <path transform="rotate(90 48 48)" d={pins} />
      <rect x="18" y="18" width="60" height="60" rx="7" />
      <path d="M33 27h36v42H27V33ZM37 37h22v22H37Z M33 64h1" />
    </Illustration>
  )
}

/**
 * Containers, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationContainers(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      {[-30, 0, 30].map((x) => <path key={x} d={node} transform={`translate(${48 + x} 64)`} />)}
      <path d={node} transform="translate(33 39)" />
      <path d={node} transform="translate(63 39)" />
      <path d="M48 6v19m-7-7 7 7 7-7M8 84h80" strokeDasharray="3 3" />
    </Illustration>
  )
}

/**
 * Network, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationNetwork(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <circle cx="48" cy="48" r="38" strokeDasharray="2 5" />
      <path d="M48 16v21M17 61l20-9m22 0 20 9M24 70l24 14 24-14M13 53V34L39 14m18 0 26 20v19" />
      <path transform="translate(48 45)" d={node} />
      <circle cx="48" cy="12" r="7" />
      <circle cx="15" cy="63" r="7" />
      <circle cx="81" cy="63" r="7" />
    </Illustration>
  )
}

/**
 * Domains, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationDomains(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <circle cx="47" cy="47" r="34" />
      <ellipse cx="47" cy="47" rx="15" ry="34" />
      <path d="M47 13v68M13 47h68M18 29q29 9 58 0M18 65q29-9 58 0" />
      <ellipse transform="rotate(-32 47 47)" cx="47" cy="47" rx="44" ry="14" strokeDasharray="2 4" />
    </Illustration>
  )
}

/**
 * Cache, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationCache(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <path d={plate} transform="translate(0 16)" />
      <path d={plate} transform="translate(0 3)" fill="var(--surface, var(--color-bg))" />
      <path d={plate} transform="translate(0 -10)" fill="var(--surface, var(--color-bg))" />
      <path d="M59 20 34 33h14l-9 11 25-14H51Z" fill="currentColor" fillOpacity=".18" />
    </Illustration>
  )
}

/**
 * Queue, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationQueue(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      {[0, 12, 24, 36].map((x) => (
        <path
          key={x}
          d="M12 18l26 13v46L12 64Z"
          transform={`translate(${x} 0)`}
          fill="var(--surface, var(--color-bg))"
          opacity={.3 + x / 52}
        />
      ))}
      <path d="M54 30l14 7m-14 2 14 7m-14 2 9 4M5 81h78l-7-6M83 81l-7 6" />
    </Illustration>
  )
}

/**
 * Volumes, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationVolumes(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <path d="M12 44 26 16q1-3 5-3h34q4 0 5 3l14 28M10 51h76v23q0 5-6 5H16q-6 0-6-5Z" />
      <path d="M10 51q0-9 8-9h60q8 0 8 9M11 61h74M22 70h4M33 70h4M24 35l7-15h34l7 15Z" />
    </Illustration>
  )
}

/**
 * Replicas, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationReplicas(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      {[0, 1, 2].map((i) => (
        <g key={i} transform={`translate(${7 + i * 28} ${i === 1 ? 9 : 34})`}>
          <ellipse cx="13" cy="10" rx="11" ry="6" />
          <path d="M2 10v24a11 6 0 0 0 22 0V10M2 22a11 6 0 0 0 22 0" />
        </g>
      ))}
      <path d="M20 31V19h11m34 0h11v12M20 78v5h56v-5M48 55v28" strokeDasharray="3 3" />
    </Illustration>
  )
}

/**
 * Regions, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationRegions(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <path d="M8 31l26-12 28 12 26-12v53L62 84 34 72 8 84ZM34 19v53M62 31v53M8 54l26-12 28 12 26-12" />
      <path d="M48 57C42 48 30 36 30 25a18 18 0 1 1 36 0c0 11-12 23-18 32Z" fill="var(--surface, var(--color-bg))" />
      <circle cx="48" cy="25" r="7" />
      <ellipse cx="48" cy="60" rx="12" ry="4" strokeDasharray="3 3" />
    </Illustration>
  )
}

/**
 * Routing, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationRouting(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <path d="M14 72h21q9 0 9-9V32q0-9 9-9h26M69 13l10 10-10 10M14 24h14q7 0 7 7v9M53 56v9q0 7 7 7h19M69 62l10 10-10 10" />
      <circle cx="12" cy="24" r="5" />
      <circle cx="12" cy="72" r="5" />
      <path d="M59 47h26M75 37l10 10-10 10" strokeDasharray="3 3" />
    </Illustration>
  )
}

/**
 * Bandwidth, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationBandwidth(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      {[14, 23, 32, 41].map((r, i) => (
        <path key={r} d={`M${48 - r} 48a${r} ${r} 0 0 1 ${2 * r} 0`} opacity={1 - i * .18} />
      ))}
      <path d="M48 32v53M38 42l10-10 10 10M12 58v6q0 9 9 9h14M84 58v6q0 9-9 9H61" />
    </Illustration>
  )
}
