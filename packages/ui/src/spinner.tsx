/**
 * A rotating ring that shows something is busy.
 * @stability unstable
 * @since 0.0.1
 */
import type { ComponentProps } from "react"

import { cn } from "./lib/cn.ts"

/**
 * Props for `Spinner`. `size` is the width and height in pixels and defaults to 16. `label` names it for assistive
 * technology. Without a `label` the spinner is hidden from assistive technology.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type SpinnerProps = Omit<ComponentProps<"svg">, "children"> & {
  readonly size?: number
  /** Accessible name. Leave unset when the spinner sits inside a control that already says it is busy. */
  readonly label?: string
}

/**
 * ConnectKit's ring: a faint track and a quarter arc, rotating at a constant speed.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Spinner({ size = 16, label, className, ...props }: SpinnerProps) {
  return (
    <svg
      {...props}
      width={size}
      height={size}
      viewBox="0 0 18 18"
      fill="none"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-slot="spinner"
      className={cn(
        "shrink-0 animate-spin motion-reduce:animate-[spin_2.4s_linear_infinite]",
        className
      )}
    >
      <circle cx="9" cy="9" r="7" stroke="currentColor" strokeOpacity="0.22" strokeWidth="2.25" />
      <path d="M9 2a7 7 0 0 1 7 7" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" />
    </svg>
  )
}
