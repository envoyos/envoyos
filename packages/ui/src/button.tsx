import { type ComponentProps, type MouseEvent, type ReactNode, useCallback } from "react"

import { Button as ButtonPrimitive, type ButtonActionDetails } from "@ui-sdk/react/button"
import { cva, type VariantProps } from "class-variance-authority"

import { type HapticKind, useHaptics } from "./haptics.tsx"
import { cn } from "./lib/cn.ts"
import { Spinner } from "./spinner.tsx"

export const buttonVariants = cva(
  [
    "group/button relative inline-flex max-w-full shrink-0 items-center justify-center gap-2 whitespace-nowrap select-none",
    "font-[550] tracking-[-0.01em] outline-none focus-ring press data-loading:active:scale-100!",
    // Pending sets aria-disabled to block presses, but a busy button keeps its full colour.
    "disabled:opacity-45 aria-disabled:not-data-pending:opacity-45 [&_svg]:pointer-events-none [&_svg]:shrink-0",
    // Small buttons keep a 44px hit area on touch screens without changing their layout.
    "pointer-coarse:before:absolute pointer-coarse:before:inset-[min(0px,calc((100%-44px)/2))]"
  ],
  {
    variants: {
      variant: {
        primary: "shadow-knob bg-ink text-on-ink not-data-disabled:hover:bg-ink-hover",
        secondary:
          "shadow-[inset_0_1px_0_rgb(255_255_255/0.06),0_1px_2px_rgb(0_0_0/0.12)] bg-bg-3 text-fg not-data-disabled:hover:bg-bg-3-hover",
        soft: "bg-field text-fg not-data-disabled:hover:bg-field-2",
        // Aave: a hairline card in light, a flat fill one step above secondary in dark where rings read
        // as noise. That step keeps it visible inside an input well, which is `field` in dark.
        outline: [
          "bg-bg text-fg shadow-hairline not-data-disabled:hover:bg-bg-2",
          "dark:bg-field-2 dark:shadow-none dark:not-data-disabled:hover:bg-[color-mix(in_srgb,var(--color-field-2),var(--color-ink)_8%)]"
        ],
        ghost: "text-fg not-data-disabled:hover:bg-hover not-data-disabled:active:bg-pressed",
        accent:
          "shadow-[inset_0_1px_0_rgb(255_255_255/0.2),0_1px_3px_rgb(0_0_0/0.18)] bg-accent-solid text-white not-data-disabled:hover:bg-accent-solid-hover",
        // White on the bright dark-theme red is 3.4:1, so dark mode deepens the fill to keep 5:1.
        danger: [
          "bg-danger text-white not-data-disabled:hover:bg-[color-mix(in_oklab,var(--color-danger)_90%,black)]",
          "dark:bg-[color-mix(in_oklab,var(--color-danger)_85%,black)] dark:not-data-disabled:hover:bg-[color-mix(in_oklab,var(--color-danger)_78%,black)]"
        ],
        "danger-soft":
          "bg-danger-tint text-danger-fg not-data-disabled:hover:bg-[color-mix(in_srgb,var(--color-danger-tint),var(--color-danger)_10%)]",
        link:
          "h-auto! rounded-xs! px-0! text-accent underline-offset-4 decoration-accent/40 not-data-disabled:hover:underline active:scale-100!"
      },
      size: {
        xs: "h-7 rounded-sm px-2.5 text-[13px] [&_svg]:size-3.5",
        sm: "h-8 rounded-sm px-3 text-sm [&_svg]:size-4",
        md: "h-10 rounded-md px-4 text-[15px] [&_svg]:size-4",
        lg: "h-12 rounded-lg px-5 text-base [&_svg]:size-[18px]",
        xl: "h-[52px] rounded-xl px-6 text-[17px] [&_svg]:size-5",
        "icon-xs": "size-7 rounded-sm [&_svg]:size-3.5",
        "icon-sm": "size-8 rounded-sm [&_svg]:size-4",
        icon: "size-10 rounded-md [&_svg]:size-[18px]",
        "icon-lg": "size-12 rounded-lg [&_svg]:size-5"
      },
      shape: {
        rounded: "",
        pill: "rounded-full"
      },
      block: {
        true: "w-full",
        false: ""
      }
    },
    defaultVariants: { variant: "primary", size: "md", shape: "rounded", block: false }
  }
)

export type ButtonProps =
  & Omit<ComponentProps<typeof ButtonPrimitive>, "className" | "children">
  & VariantProps<typeof buttonVariants>
  & {
    readonly className?: string
    readonly children?: ReactNode
    /** Shows the spinner without a Promise, for state you track yourself. */
    readonly loading?: boolean
    /** Haptic on press, on devices that have one. `false` turns it off. */
    readonly haptic?: HapticKind | false
  }

/**
 * Labels never wrap; wrap a label that can grow in `<span className="truncate">` and it ends in an
 * ellipsis once the button reaches its container's width.
 *
 * A press returning a Promise keeps the button pending: the label fades out under a spinner, so the
 * width never jumps.
 */
export function Button({
  className,
  variant,
  size,
  shape,
  block,
  loading = false,
  haptic = "light",
  onClick,
  children,
  ...props
}: ButtonProps) {
  const trigger = useHaptics()
  const press = useCallback(
    (event: MouseEvent<HTMLElement>, details: ButtonActionDetails) => {
      // A tracked `loading` state ignores presses the way a pending Promise does.
      if (loading) {
        return
      }
      if (haptic) {
        trigger(haptic)
      }
      return onClick?.(event, details)
    },
    [haptic, loading, onClick, trigger]
  )
  return (
    <ButtonPrimitive
      {...props}
      data-loading={loading || undefined}
      aria-busy={loading || undefined}
      className={cn(buttonVariants({ variant, size, shape, block }), className)}
      onClick={press}
    >
      <span className="inline-flex min-w-0 items-center justify-center gap-[inherit] transition-[opacity,filter,translate] duration-200 ease-snappy group-data-loading/button:-translate-y-0.5 group-data-loading/button:opacity-0 group-data-loading/button:blur-[2px] group-data-pending/button:-translate-y-0.5 group-data-pending/button:opacity-0 group-data-pending/button:blur-[2px] motion-reduce:translate-y-0! motion-reduce:blur-none!">
        {children}
      </span>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 grid translate-y-1 place-items-center opacity-0 transition-[opacity,translate] duration-200 ease-snappy group-data-loading/button:translate-y-0 group-data-loading/button:opacity-100 group-data-pending/button:translate-y-0 group-data-pending/button:opacity-100 motion-reduce:translate-y-0"
      >
        <Spinner />
      </span>
    </ButtonPrimitive>
  )
}
