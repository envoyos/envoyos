/**
 * Keyboard key caps for showing shortcuts.
 * @stability unstable
 * @since 0.0.1
 */
import type { ComponentProps } from "react"

import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "./lib/cn.ts"

/**
 * Class names for `Kbd`. `variant` defaults to `cap` and `size` to `md`. Use `dark` on an `ink` fill.
 * @stability unstable
 * @category styling
 * @since 0.0.1
 */
export const kbdVariants = cva(
  "inline-flex items-center justify-center rounded-[7px] font-sans font-medium tabular whitespace-nowrap select-none",
  {
    variants: {
      variant: {
        cap:
          "bg-bg text-fg-muted shadow-[0_0_0_1px_var(--color-border-strong),0_1.5px_0_0_var(--color-border-strong)] dark:bg-action",
        soft: "bg-field text-fg-muted",
        // On an `ink` fill, which flips between themes, so it follows `on-ink` rather than white.
        dark: "bg-on-ink/15 text-on-ink shadow-[0_0_0_1px_color-mix(in_srgb,var(--color-on-ink)_14%,transparent)]"
      },
      size: {
        sm: "h-5 min-w-5 px-1 text-[11px]",
        md: "h-6 min-w-6 px-1.5 text-[12px]",
        lg: "h-7 min-w-7 px-2 text-[13px]"
      }
    },
    defaultVariants: { variant: "cap", size: "md" }
  }
)

/**
 * Props for `Kbd`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type KbdProps = ComponentProps<"kbd"> & VariantProps<typeof kbdVariants>

/**
 * A key cap: a hairline and a 1.5px bottom edge, so it sits on the page like a real key.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Kbd({ className, variant, size, ...props }: KbdProps) {
  return <kbd {...props} className={cn(kbdVariants({ variant, size }), className)} />
}

/**
 * Lays several `Kbd` keys out in a row, such as a chord.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function KbdGroup({ className, ...props }: ComponentProps<"kbd">) {
  return <kbd {...props} className={cn("inline-flex items-center gap-1 font-sans", className)} />
}
