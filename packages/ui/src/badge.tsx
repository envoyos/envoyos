import type { ComponentProps } from "react"

import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "./lib/cn.ts"

export const badgeVariants = cva(
  "inline-flex shrink-0 items-center gap-1.5 rounded-full font-semibold whitespace-nowrap tabular [&_svg]:size-3.5 [&_svg]:shrink-0",
  {
    variants: {
      tone: {
        neutral: "bg-bg-3 text-fg-muted",
        live: "bg-valid-tint text-valid-fg",
        paused: "bg-warning-tint text-warning-fg",
        accent: "bg-accent-100 text-accent-700",
        danger: "bg-danger-tint text-danger-fg",
        info: "bg-info-tint text-info-fg",
        solid: "bg-ink text-on-ink",
        outline: "bg-bg text-fg shadow-hairline",
        glass: "bg-white/20 text-white backdrop-blur-sm"
      },
      size: {
        sm: "h-[22px] px-2 text-[11px]",
        md: "h-[26px] px-2.5 text-xs",
        lg: "h-8 px-3 text-[13px]"
      }
    },
    defaultVariants: { tone: "neutral", size: "md" }
  }
)

export type BadgeProps =
  & ComponentProps<"span">
  & VariantProps<typeof badgeVariants>
  & {
    /** A leading status dot. `pulse` adds a slow ring for something live. */
    readonly dot?: boolean | "pulse"
  }

export function Badge({ className, tone, size, dot = false, children, ...props }: BadgeProps) {
  return (
    <span {...props} data-slot="badge" className={cn(badgeVariants({ tone, size }), className)}>
      {dot ?
        (
          <span aria-hidden="true" className="relative inline-flex size-1.5">
            {dot === "pulse" ?
              (
                <span className="absolute inset-0 animate-ping rounded-full bg-current opacity-60 motion-reduce:hidden" />
              ) :
              null}
            <span className="relative size-1.5 rounded-full bg-current" />
          </span>
        ) :
        null}
      {children}
    </span>
  )
}

export type BadgeCountProps = ComponentProps<"span"> & {
  readonly count: number
  /** Above this, shows `max+`. */
  readonly max?: number
}

/** A count bubble for tabs, nav items and avatars. */
export function BadgeCount({ count, max = 99, className, ...props }: BadgeCountProps) {
  return (
    <span
      {...props}
      className={cn(
        "inline-grid h-5 min-w-5 place-items-center rounded-full bg-ink px-1.5 text-[11px] leading-none font-semibold text-on-ink tabular",
        className
      )}
    >
      {count > max ? `${max}+` : count}
    </span>
  )
}
