/**
 * The arrow a popup points at its trigger with, drawn to continue the popup surface's ring.
 * @stability unstable
 * @since 0.0.1
 */

const SHAPES = {
  sm: { width: 12, height: 6, path: "M0 6c2.3 0 3.6-1.6 4.8-3.2a1.5 1.5 0 0 1 2.4 0C8.4 4.4 9.7 6 12 6" },
  md: { width: 16, height: 8, path: "M0 8c3 0 5-2 6.6-4.2a1.7 1.7 0 0 1 2.8 0C11 6 13 8 16 8" }
} as const

/**
 * The arrow's glyph, filled with `currentColor`. Put it inside a ui-sdk `*Arrow` part, which places and rotates it;
 * set the part's text colour to the popup's surface. `sm` suits tooltips, `md` popovers and hover cards.
 * @category popups
 * @stability unstable
 * @since 0.0.1
 */
export function FloatingArrow({ size = "md" }: { readonly size?: keyof typeof SHAPES }) {
  const shape = SHAPES[size]

  return (
    // The stroke continues the surface's ring around the arrow; the fill hides the ring at its base.
    <svg
      width={shape.width}
      height={shape.height}
      viewBox={`0 0 ${shape.width} ${shape.height}`}
      aria-hidden="true"
      className="block overflow-visible"
    >
      <path d={shape.path} fill="currentColor" stroke="var(--color-border)" />
    </svg>
  )
}
