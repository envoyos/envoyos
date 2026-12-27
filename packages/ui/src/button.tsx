/**
 * The button, with its variants, a pending state, and a haptic on press.
 * @stability unstable
 * @since 0.0.1
 */
import { Button as ButtonPrimitive, type ButtonActionDetails } from "@ui-sdk/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { type ComponentProps, type MouseEvent, type ReactNode, useCallback } from "react"

import { type HapticKind, useHaptics } from "./haptics.tsx"
import { cn } from "./lib/cn.ts"
import { Spinner } from "./spinner.tsx"

/**
 * Class names for the button. `variant` defaults to `primary`, `size` to `md`, `shape` to `pill`, and `block` to
 * `false`. Sizes below `lg` keep a 44px hit area on touch screens. The `unstyled` variant adds no visual styling.
 * @stability unstable
 * @category styling
 * @since 0.0.1
 */
export const buttonVariants = cva(
  [
    "group/button relative inline-flex max-w-full shrink-0 items-center justify-center gap-1.5 whitespace-nowrap select-none",
    "font-medium outline-none focus-ring press",
    // Pending sets aria-disabled to block presses, but a busy button keeps its full colour.
    "disabled:opacity-45 aria-disabled:not-data-pending:opacity-45 [&_svg]:pointer-events-none [&_svg]:shrink-0",
    // Small buttons keep a 44px hit area on touch screens without changing their layout.
    "pointer-coarse:before:absolute pointer-coarse:before:inset-[min(0px,calc((100%-44px)/2))]"
  ],
  {
    variants: {
      variant: {
        unstyled: "",
        primary:
          "border-[0.5px] border-transparent tracking-normal shadow-control bg-accent-solid text-white dark:text-[lch(100%_5_288.421)] not-data-disabled:hover:bg-accent-solid-hover not-data-disabled:active:shadow-none",
        secondary: "surface-control text-fg",
        soft: "bg-field text-fg not-data-disabled:hover:bg-field-2",
        outline: "bg-transparent text-fg shadow-hairline not-data-disabled:hover:bg-hover",
        ghost: "text-fg not-data-disabled:hover:bg-hover not-data-disabled:active:bg-pressed",
        accent: "bg-accent-100 text-accent-700 not-data-disabled:hover:bg-accent-200",
        // White on the bright dark-theme red is 3.4:1, so dark mode deepens the fill to keep 5:1.
        danger: [
          "bg-danger text-white not-data-disabled:hover:bg-[color-mix(in_oklab,var(--color-danger)_90%,black)]",
          "dark:bg-[color-mix(in_oklab,var(--color-danger)_85%,black)] dark:not-data-disabled:hover:bg-[color-mix(in_oklab,var(--color-danger)_78%,black)]"
        ],
        "danger-soft":
          "bg-danger-tint text-danger-fg not-data-disabled:hover:bg-[color-mix(in_srgb,var(--color-danger-tint),var(--color-danger)_10%)]",
        link:
          "h-auto! rounded-xs! px-0! text-accent underline-offset-4 decoration-accent/40 not-data-disabled:hover:underline"
      },
      size: {
        custom: "",
        xs: "h-(--control-xs) px-1.5 text-[11px] [&_svg]:size-3",
        sm: "h-(--control-sm) px-2 text-xs [&_svg]:size-3.5",
        md: "h-(--control-md) pointer-coarse:h-(--control-touch) px-2.5 text-xs [&_svg]:size-3.5",
        lg: "h-(--control-lg) pointer-coarse:h-(--control-touch) px-3 text-[13px] [&_svg]:size-4",
        // The large field's height with roomier text, for a lone form submit.
        xl: "h-(--control-field-lg) pointer-coarse:h-(--control-touch) px-4 text-sm [&_svg]:size-4",
        "icon-xs": "size-(--control-xs) [&_svg]:size-3",
        "icon-sm": "size-(--control-sm) [&_svg]:size-3.5",
        icon: "size-(--control-md) [&_svg]:size-4",
        "icon-lg": "size-(--control-lg) [&_svg]:size-4"
      },
      shape: {
        rounded: "rounded-md",
        pill: "rounded-full"
      },
      block: {
        true: "w-full",
        false: ""
      }
    },
    defaultVariants: { variant: "primary", size: "md", shape: "pill", block: false }
  }
)

/**
 * Props for `Button`. Every other prop passes through to the underlying button.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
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
 * @stability unstable
 * @category components
 * @since 0.0.1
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
      // Returning early alone still lets the browser submit the form.
      if (loading) {
        event.preventDefault()

        return
      }

      if (haptic) {
        trigger(haptic)
      }

      return onClick?.(event, details)
    },
    [haptic, loading, onClick, trigger]
  )
  // A desktop tile or other custom surface owns the layout of its direct children.
  if (variant === "unstyled") {
    return (
      <ButtonPrimitive
        {...props}
        className={cn("focus-ring disabled:opacity-45", className)}
        aria-busy={loading || props["aria-busy"]}
        aria-disabled={loading || props["aria-disabled"]}
        onClick={press}
      >
        {children}
      </ButtonPrimitive>
    )
  }

  return (
    <ButtonPrimitive
      {...props}
      data-loading={loading || undefined}
      aria-busy={loading || props["aria-busy"]}
      aria-disabled={loading || props["aria-disabled"]}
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
