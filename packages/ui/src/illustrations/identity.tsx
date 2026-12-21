/**
 * Line drawings for identity and access: passkeys, sessions, secrets and people.
 * @stability unstable
 * @since 0.0.1
 */
import { Illustration, type IllustrationProps } from "../illustration.tsx"

const shield = "M48 7Q65 18 83 18V40Q83 72 48 89Q13 72 13 40V18Q31 18 48 7Z"
const credential = "M10 17h76v59H10zM10 29h76M17 23h10"

/**
 * Passkeys, drawn on the `Illustration` frame.
 * @category illustrations
 * @stability unstable
 * @since 0.0.1
 */
export function IllustrationPasskeys(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <path d="M17 55V40a28 28 0 1 1 56 0M10 42a35 35 0 0 1 70-3M19 71q5-9 5-30a21 21 0 1 1 42 0v6M27 79q5-15 5-38a13 13 0 1 1 26 0v10M37 83q5-18 5-41m7-3q0 30-4 47" />
      <path d="M65 65a11 11 0 1 1 11 0v7h-5v6h5v6H65Z" fill="var(--surface, var(--color-bg))" />
      <circle cx="70.5" cy="56" r="2" />
    </Illustration>
  )
}

/**
 * Sessions, drawn on the `Illustration` frame.
 * @category illustrations
 * @stability unstable
 * @since 0.0.1
 */
export function IllustrationSessions(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <rect x="7" y="12" width="79" height="56" rx="5" />
      <path d="M8 55h78M43 62h7M39 68l-3 10H24v4h41M53 68l3 10" />
      <rect x="60" y="35" width="28" height="52" rx="5" fill="var(--surface, var(--color-bg))" />
      <path d="M69 40h10M71 81h6" />
    </Illustration>
  )
}

/**
 * Permissions, drawn on the `Illustration` frame.
 * @category illustrations
 * @stability unstable
 * @since 0.0.1
 */
export function IllustrationPermissions(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <path d={credential} />
      <circle cx="31" cy="46" r="8" />
      <path d="M18 67q0-11 13-11t13 11ZM53 41h23M53 49h15M54 62l5 5 13-13" />
    </Illustration>
  )
}

/**
 * Secrets, drawn on the `Illustration` frame.
 * @category illustrations
 * @stability unstable
 * @since 0.0.1
 */
export function IllustrationSecrets(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <rect x="11" y="11" width="73" height="72" rx="10" />
      <rect x="18" y="18" width="59" height="58" rx="6" />
      <circle cx="44" cy="47" r="18" />
      <circle cx="44" cy="47" r="6" />
      <path d="M44 41V29M39 50l-10 6m20-6 10 6M69 37v20M21 83v4h9v-4M66 83v4h9v-4" />
    </Illustration>
  )
}

/**
 * Verified, drawn on the `Illustration` frame.
 * @category illustrations
 * @stability unstable
 * @since 0.0.1
 */
export function IllustrationVerified(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <path d={shield} />
      <path d={shield} transform="translate(10 10) scale(.79)" />
      <path d="M33 46l11 11 20-23" strokeWidth="3" />
    </Illustration>
  )
}

/**
 * Invites, drawn on the `Illustration` frame.
 * @category illustrations
 * @stability unstable
 * @since 0.0.1
 */
export function IllustrationInvites(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <path d="M8 37l40-29 40 29v42q0 5-5 5H13q-5 0-5-5ZM8 37l40 27 40-27M10 81l29-23M86 81 57 58" />
      <path d="M21 45V19h54v26L48 64Z" fill="var(--surface, var(--color-bg))" />
      <path d="M48 27v23M37 38h22" />
    </Illustration>
  )
}

/**
 * Audit, drawn on the `Illustration` frame.
 * @category illustrations
 * @stability unstable
 * @since 0.0.1
 */
export function IllustrationAudit(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <path d="M31 13H15v72h60V13H59M33 9h26v11H33ZM24 32l4 4 8-8m6 5h23M24 47l4 4 8-8m6 5h10M24 62l4 4 8-8" />
      <circle cx="63" cy="61" r="15" fill="var(--surface, var(--color-bg))" />
      <path d="M74 72l13 13M56 61l5 5 9-10" />
    </Illustration>
  )
}

/**
 * Encryption, drawn on the `Illustration` frame.
 * @category illustrations
 * @stability unstable
 * @since 0.0.1
 */
export function IllustrationEncryption(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <path
        d="M8 29 48 9l40 20v38L48 87 8 67ZM8 29l40 20 40-20M48 49v38M28 19l40 20M68 19 28 39"
        strokeDasharray="4 3"
      />
      <rect x="32" y="39" width="32" height="26" rx="5" fill="var(--surface, var(--color-bg))" />
      <path d="M39 39v-7a9 9 0 0 1 18 0v7M48 49v7" strokeWidth="2" />
    </Illustration>
  )
}

/**
 * Recovery, drawn on the `Illustration` frame.
 * @category illustrations
 * @stability unstable
 * @since 0.0.1
 */
export function IllustrationRecovery(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <path d="M27 38a21 21 0 1 1 28 20L30 83H11V70l9-9h9v-9l6-6Z" />
      <circle cx="53" cy="28" r="6" />
      <path d="M17 76l21-21M60 81a22 22 0 0 0 23-22M75 67l8-8 7 9" />
    </Illustration>
  )
}

/**
 * Firewall, drawn on the `Illustration` frame.
 * @category illustrations
 * @stability unstable
 * @since 0.0.1
 */
export function IllustrationFirewall(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <path d="M8 19h80v59H8zM8 34h80M8 49h80M8 64h80M28 19v15M66 19v15M46 34v15M28 49v15M66 49v15M46 64v14" />
      <path d={shield} transform="translate(26 23) scale(.48)" fill="var(--surface, var(--color-bg))" />
      <path d="M44 46h10" strokeWidth="3" />
    </Illustration>
  )
}

/**
 * Tokens, drawn on the `Illustration` frame.
 * @category illustrations
 * @stability unstable
 * @since 0.0.1
 */
export function IllustrationTokens(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      {[16, 8, 0].map((n) => (
        <g key={n} transform={`translate(${-n / 2} ${n})`}>
          <ellipse cx="53" cy="40" rx="32" ry="29" fill="var(--surface, var(--color-bg))" />
        </g>
      ))}
      <ellipse cx="53" cy="40" rx="26" ry="23" />
      <path d="M46 31l-10 9 10 9m14-18 10 9-10 9m-4-23-6 28" />
    </Illustration>
  )
}

/**
 * People, drawn on the `Illustration` frame.
 * @category illustrations
 * @stability unstable
 * @since 0.0.1
 */
export function IllustrationPeople(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <circle cx="48" cy="30" r="14" />
      <circle cx="18" cy="40" r="9" />
      <circle cx="78" cy="40" r="9" />
      <path d="M6 72v-7q0-13 13-13 8 0 11 6M90 72v-7q0-13-13-13-8 0-11 6M23 80V73a25 25 0 0 1 50 0v7Z" />
    </Illustration>
  )
}
