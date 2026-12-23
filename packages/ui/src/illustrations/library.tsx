/**
 * Line drawings for files and media: folders, photos, documents and transfers.
 * @stability unstable
 * @since 0.0.1
 */
import { Illustration, type IllustrationProps } from "../illustration.tsx"

function WindowFrame() {
  return (
    <>
      <rect x="9" y="13" width="78" height="70" rx="7" />
      <path d="M9 28h78M17 21h1m6 0h1m6 0h1" />
    </>
  )
}
const folder = "M9 23q0-5 5-5h24l9 10h35q5 0 5 5v41q0 5-5 5H14q-5 0-5-5ZM9 38h78"

/**
 * Folders, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationFolders(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <path d={folder} transform="translate(0 -9)" />
      <path d={folder} fill="var(--surface, var(--color-bg))" />
      <path d="M18 67h18m-18-7h28" />
    </Illustration>
  )
}

/**
 * Photos, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationPhotos(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <rect x="11" y="20" width="65" height="61" rx="5" transform="rotate(-10 43 50)" />
      <g transform="rotate(6 50 44)">
        <rect x="20" y="12" width="65" height="59" rx="5" fill="var(--surface, var(--color-bg))" />
        <path d="M26 60l15-19 9 11 9-14 20 22ZM26 18h53v46H26Z" />
        <circle cx="42" cy="29" r="6" />
      </g>
    </Illustration>
  )
}

/**
 * Video, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationVideo(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <rect x="7" y="16" width="82" height="64" rx="4" />
      <path d="M7 28h82M7 68h82M39 35l23 13-23 13Z" />
      {[16, 29, 42, 55, 68, 81].map((x) => <path d={`M${x} 20v4m0 48v4`} strokeWidth="4" key={x} />)}
    </Illustration>
  )
}

/**
 * Audio, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationAudio(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      {[7, 18, 27, 13, 37, 24, 12, 32, 19, 25, 9].map((h, i) => (
        <path d={`M${8 + i * 8} ${48 - h}v${2 * h}`} key={i} strokeWidth="3" />
      ))}
    </Illustration>
  )
}

/**
 * Sharing, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationSharing(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <circle cx="21" cy="48" r="12" />
      <circle cx="71" cy="20" r="12" />
      <circle cx="71" cy="76" r="12" />
      <path
        d="M31 41l30-16M31 55l30 16M21 30A34 34 0 0 1 49 12M21 66a34 34 0 0 0 28 18M78 38q5 10 0 20"
        strokeDasharray="4 3"
      />
    </Illustration>
  )
}

/**
 * Uploads, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationUploads(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <path d="M14 50v21q0 8 8 8h52q8 0 8-8V50M21 58v10q0 4 4 4h46q4 0 4-4V58M48 59V9M29 28 48 9l19 19M29 39l19-19 19 19" />
    </Illustration>
  )
}

/**
 * Downloads, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationDownloads(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <path d="M9 59H34l6 9h16l6-9h25v17q0 6-6 6H15q-6 0-6-6ZM9 59l11-20h9m38 0h9l11 20M48 10v45M33 40l15 15 15-15" />
    </Illustration>
  )
}

/**
 * Notes, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationNotes(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <path d="M17 9h66v54L62 85H17ZM62 85V63h21M29 10v74M39 24h32M39 36h32M39 48h19" />
      {[20, 34, 48, 62, 76].map((y) => <path d={`M10 ${y}h12`} key={y} strokeWidth="3" />)}
    </Illustration>
  )
}

/**
 * Sheets, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationSheets(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <WindowFrame />
      <path d="M9 41h78M9 55h78M9 69h78M25 28v55M46 28v55M67 28v55" />
      <rect x="25" y="41" width="42" height="28" strokeWidth="2" fill="currentColor" fillOpacity=".12" />
      <path d="M65 67h4v4h-4Z" fill="currentColor" />
    </Illustration>
  )
}

/**
 * Slides, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationSlides(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <path d="M8 12h80v7H8ZM13 19v44h70V19M48 64v21M32 85l16-16 16 16M23 51V40m8 11V34m8 17V28M52 32h20M52 40h20M52 48h11" />
    </Illustration>
  )
}

/**
 * Sites, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationSites(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <WindowFrame />
      <path d="M17 36h62v19H17ZM17 62h18v13H17ZM40 62h16v13H40ZM61 62h18v13H61Z" />
      <path d="M38 45h20" strokeWidth="3" />
    </Illustration>
  )
}

/**
 * Archive, drawn on the `Illustration` frame.
 * @stability unstable
 * @category illustrations
 * @since 0.0.1
 */
export function IllustrationArchive(props: IllustrationProps) {
  return (
    <Illustration {...props}>
      <path d="M8 17h80v15H8ZM13 32v45q0 5 5 5h60q5 0 5-5V32M19 32v43h58V32M35 43h26v11H35ZM34 24h28" />
    </Illustration>
  )
}
