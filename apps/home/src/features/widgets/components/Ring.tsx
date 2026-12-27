/**
 * A figure inside a ring that fills clockwise. A short tile has no room for the ring and shows only the figure.
 * @stability unstable
 * @since 0.0.1
 */
import type { ReactNode } from "react"

/**
 * `share` runs from 0 to 1. The ring is decoration: the figure, or a progress bar beside it, says the value.
 * @internal
 */
export function Ring({ share, tone, children }: { share: number; tone: string; children: ReactNode }) {
  // A round cap paints a dot even at zero, so an empty ring draws no arc.
  const arc = share > 0 ? Math.max(1, 100 * Math.min(1, share)) : 0

  return (
    <span className="relative min-w-0 tall:mx-auto tall:grid tall:size-[min(67cqmin,300px)] tall:shrink-0 tall:place-items-center">
      <svg aria-hidden="true" viewBox="0 0 100 100" className="absolute inset-0 hidden size-full -rotate-90 tall:block">
        <circle cx="50" cy="50" r="46" fill="none" stroke="currentColor" strokeWidth="6" opacity=".12" />
        {arc > 0 && (
          <circle
            cx="50"
            cy="50"
            r="46"
            fill="none"
            pathLength={100}
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={arc + " 100"}
            className={tone}
          />
        )}
      </svg>
      {children}
    </span>
  )
}
