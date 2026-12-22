/**
 * Avatar example: an image that loads, one that fails and falls back to initials, and a square one.
 * @stability unstable
 * @since 0.0.1
 */
import { Avatar } from "@envoyos/ui/avatar"

// An inline portrait, so the example makes no network request.
const PORTRAIT = `data:image/svg+xml,${
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">`
      + `<rect width="96" height="96" fill="hsl(200 55% 62%)"/>`
      + `<circle cx="48" cy="38" r="17" fill="hsl(200 45% 88%)"/>`
      + `<ellipse cx="48" cy="92" rx="32" ry="28" fill="hsl(200 45% 88%)"/>`
      + `</svg>`
  )
}`

/**
 * An image that loads, one that fails and falls back to initials, and a square one.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Image() {
  return (
    <>
      <figure className="m-0 flex flex-col items-center gap-3">
        <Avatar name="Mira Okafor" src={PORTRAIT} />
        <figcaption className="font-mono text-[11px] text-fg-subtle">loaded</figcaption>
      </figure>
      <figure className="m-0 flex flex-col items-center gap-3">
        <Avatar name="Mira Okafor" src="/missing-portrait.png" />
        <figcaption className="font-mono text-[11px] text-fg-subtle">failed</figcaption>
      </figure>
      <figure className="m-0 flex flex-col items-center gap-3">
        <Avatar name="Mira Okafor" src={PORTRAIT} shape="square" />
        <figcaption className="font-mono text-[11px] text-fg-subtle">square</figcaption>
      </figure>
    </>
  )
}
