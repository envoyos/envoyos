/**
 * Colours for an account or a person: a stable fill from a name, and the text colour that reads on it.
 *
 * @stability unstable
 * @since 0.0.1
 */

const PALETTE = [
  "#5f5de7",
  "#0a6fc0",
  "#17804a",
  "#c43a08",
  "#c2335f",
  "#7c3fe0",
  "#0b7a85",
  "#955a2b"
] as const

/**
 * A stable colour for a name, so the same person always gets the same avatar.
 *
 * @stability unstable
 * @category display
 * @since 0.0.1
 */
export function colorFor(seed: string): string {
  let hash = 0
  for (const char of seed) {
    hash = (hash * 31 + char.charCodeAt(0)) | 0
  }

  return PALETTE[Math.abs(hash) % PALETTE.length] ?? PALETTE[0]
}

// WCAG 2 relative luminance of a `#rrggbb` colour.
const luminance = (hex: string): number => {
  const channel = (offset: number) => {
    const value = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255

    return value <= 0.039_28 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  }

  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5)
}

const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)

/**
 * Near-black text for light fills.
 *
 * @stability unstable
 * @category display
 * @since 0.0.1
 */
export const DARK_INK = "#171717"

/**
 * The text colour that reads best on `fill` (`#rrggbb`): white, or near-black when that contrasts more, so an
 * account's own colour never leaves its initial under 4.5:1 where either can reach it. Other colour forms get white.
 *
 * @stability unstable
 * @category display
 * @since 0.0.1
 */
export function inkOn(fill: string): string {
  if (!/^#[0-9a-f]{6}$/i.test(fill)) {
    return "#ffffff"
  }
  const background = luminance(fill)

  return contrast(background, 1) >= contrast(background, luminance(DARK_INK)) ? "#ffffff" : DARK_INK
}
