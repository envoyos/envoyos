/**
 * A layered folder for the small, single-action views.
 * @stability unstable
 * @since 0.0.1
 */
import { type ReactNode, useId } from "react"

/**
 * A layered folder that frames a single-action view.
 * @internal
 */
export function Envelope({ children }: { children: ReactNode }) {
  const id = useId()

  return (
    <svg viewBox="0 0 168 94" width="168" height="94" aria-hidden="true" className="mx-auto overflow-visible">
      <defs>
        <linearGradient id={id + "back"} x2="0.4" y2="1">
          <stop stopColor="#a4a5ff" />
          <stop offset="1" stopColor="#383997" />
        </linearGradient>
        <linearGradient id={id + "sheet"} x2="0.4" y2="1">
          <stop stopColor="white" />
          <stop offset="1" stopColor="#b6b9ff" />
        </linearGradient>
        <linearGradient id={id + "front"} x2="0.35" y2="1">
          <stop stopColor="#9398ff" />
          <stop offset="1" stopColor="#5557ca" />
        </linearGradient>
        <radialGradient id={id + "shadow"}>
          <stop stopColor="#615cde" stopOpacity=".35" />
          <stop offset="1" stopColor="#615cde" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse fill={"url(#" + id + "shadow)"} cx="84" cy="78" rx="56" ry="14" />
      <g fill="none" stroke="currentColor" className="text-accent" opacity=".65">
        <path d="M19 38h6m-3-3v6m117 13h7m-3.5-3.5v7M122 13h4m-2-2v4M33 65h4m-2-2v4" />
        <circle cx="134" cy="33" r="1" />
        <circle cx="43" cy="23" r="1" />
      </g>
      <path
        d="M49 71 44 29Q43 23 50 23H68Q72 23 75 27L78 30H116Q122 30 121 36L118 70Q118 77 110 77H56Q49 77 49 71Z"
        fill={"url(#" + id + "back)"}
        stroke="#b7b9ff"
        strokeWidth=".7"
      />
      <g className="origin-[84px_65px] motion-safe:transition-transform motion-safe:duration-200 group-hover/picker:-translate-y-1 group-focus-within/picker:-translate-y-1">
        <rect x="56" y="18" width="54" height="47" rx="5" fill="#c6c9ff" transform="rotate(-9 84 45)" />
        <g transform="rotate(8 84 45)">
          <rect
            x="61"
            y="16"
            width="51"
            height="47"
            rx="5"
            fill={"url(#" + id + "sheet)"}
            stroke="white"
            strokeWidth=".8"
          />
          <path d="M69 24h13m-13 6h34m-34 6h25" fill="none" stroke="#a7aada" strokeWidth="2" strokeLinecap="round" />
        </g>
      </g>
      <path
        d="M48 46Q47 40 54 40H119Q125 40 123 47L118 72Q117 78 110 78H56Q50 78 49 72Z"
        fill={"url(#" + id + "front)"}
        stroke="#b3b6ff"
        strokeWidth=".9"
      />
      <path d="M54 41H118" stroke="white" opacity=".42" />
      <g transform="translate(74 49)" fill="none" color="white">{children}</g>
    </svg>
  )
}
