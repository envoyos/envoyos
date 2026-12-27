/**
 * A segmented control: a row of mutually exclusive options with a sliding selection pill.
 * @stability unstable
 * @since 0.0.1
 */
import {
  SegmentedControl as SegmentedControlRoot,
  SegmentedControlIndicator,
  SegmentedControlItem as SegmentedControlItemPrimitive
} from "@ui-sdk/react/segmented-control"
import { cva, type VariantProps } from "class-variance-authority"
import type { ComponentProps, ReactNode } from "react"

import { useHapticHandler } from "./haptics.tsx"
import { type ClassNameProp, cn } from "./lib/cn.ts"

const root = cva(
  "relative inline-flex isolate items-stretch rounded-md bg-field-2 dark:bg-field p-[3px] [--seg-inner:5px] data-disabled:opacity-45 data-[orientation=vertical]:flex-col",
  {
    variants: {
      size: {
        sm: "h-(--control-sm) text-xs",
        md: "h-(--control-md) pointer-coarse:h-(--control-touch) text-[13px]",
        lg: "h-(--control-lg) pointer-coarse:h-(--control-touch) rounded-lg text-[13px] [--seg-inner:7px]"
      },
      block: { true: "flex w-full", false: "" }
    },
    defaultVariants: { size: "md", block: false }
  }
)

/**
 * Props for `SegmentedControl`. `size` is `sm`, `md` or `lg` and defaults to `md`. `block` stretches it to the
 * full width. Changing the value fires a selection haptic.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type SegmentedControlProps =
  & Omit<
    ComponentProps<typeof SegmentedControlRoot>,
    "className" | "children"
  >
  & VariantProps<typeof root>
  & { readonly className?: string; readonly children?: ReactNode }

/**
 * The raised pill (white in light, a step lighter in dark) glides to the checked item using the indicator's measured position, so it lands on
 * items of any width.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SegmentedControl({
  className,
  size,
  block,
  children,
  onValueChange,
  ...props
}: SegmentedControlProps) {
  const change = useHapticHandler("selection", onValueChange)

  return (
    <SegmentedControlRoot
      {...props}
      onValueChange={change}
      className={cn(root({ size, block }), className)}
    >
      <SegmentedControlIndicator
        className={cn(
          "absolute -z-10 rounded-(--seg-inner) bg-panel opacity-0 shadow-(--shadow-control) dark:bg-field-2 dark:ring-[0.5px] dark:ring-white/15",
          "top-(--segmented-control-indicator-top) left-(--segmented-control-indicator-left) h-(--segmented-control-indicator-height) w-(--segmented-control-indicator-width)",
          "transition-[left,top,width,height,opacity] duration-150 ease-swift data-visible:opacity-100 motion-reduce:transition-opacity"
        )}
      />
      {children}
    </SegmentedControlRoot>
  )
}

/**
 * One option in a `SegmentedControl`. Give each a unique `value`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SegmentedControlItem({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof SegmentedControlItemPrimitive>>) {
  return (
    <SegmentedControlItemPrimitive
      {...props}
      className={cn(
        "inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-(--seg-inner) px-3 font-medium whitespace-nowrap text-fg-muted select-none",
        "transition-colors duration-150 hover:text-fg hover:duration-0 focus-ring data-checked:text-ink",
        "data-disabled:pointer-events-none data-disabled:not-in-data-disabled:opacity-45 [&_svg]:size-4",
        className
      )}
    />
  )
}
