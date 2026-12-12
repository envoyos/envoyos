import { useCallback, useMemo } from "react"

import { cn } from "@envoyos/ui/lib/cn"

export interface PostDotProps {
  /** The colour of the account the suggestion is for. */
  readonly colour: string
  readonly handle: string
  /** `open`: tide suggests answering the post; `posted`: the post answered a suggestion. */
  readonly state: "open" | "posted"
  /** The angle to answer with, shown on hover; none for a posted one. */
  readonly angle: string | null
  /** Opens Ask on the post. */
  readonly onOpen: () => void
  readonly className?: string
}

/**
 * tide's mark on a post in X's action bar: a 6 px dot in the account's colour (a ring once posted). Hovering or
 * focusing it shows the account and the angle; clicking opens Ask on the post. Its own hover card, not a portal, so it
 * renders inside the extension's shadow root.
 *
 * @since 0.0.0
 * @category components
 * @stability unstable
 */
export function PostDot({ colour, handle, state, angle, onOpen, className }: PostDotProps) {
  const open = useCallback(() => onOpen(), [onOpen])
  const tint = useMemo(() => state === "open" ? { backgroundColor: colour } : { color: colour }, [colour, state])
  const label = state === "open" ? `tide suggests answering for @${handle}` : `Posted for @${handle}`
  return (
    <span data-slot="post-dot" className={cn("group/dot relative inline-flex", className)}>
      <button
        type="button"
        aria-label={angle === null ? label : `${label}: ${angle}`}
        onClick={open}
        className="focus-ring inline-flex size-8 items-center justify-center rounded-full hover:bg-hover"
      >
        <span
          aria-hidden="true"
          className={cn("size-1.5 rounded-full", state === "posted" && "bg-transparent ring-[1.5px] ring-current")}
          style={tint}
        />
      </button>
      <span
        role="presentation"
        className={cn(
          "pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 w-max max-w-[280px] -translate-x-1/2",
          "rounded-lg bg-popover px-3 py-2 text-[13px] leading-[18px] text-fg shadow-menu",
          "opacity-0 transition-opacity duration-150 group-hover/dot:opacity-100 group-focus-within/dot:opacity-100"
        )}
      >
        <span className="block font-semibold">
          {state === "open" ? `Answer as @${handle}` : `Posted as @${handle}`}
        </span>
        {angle === null ? null : <span className="block text-fg-muted text-pretty">{angle}</span>}
      </span>
    </span>
  )
}
