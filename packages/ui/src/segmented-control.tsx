import { type ComponentProps, type ReactNode, useCallback } from "react"

import {
  SegmentedControl as SegmentedControlRoot,
  SegmentedControlIndicator,
  SegmentedControlItem as SegmentedControlItemPrimitive
} from "@ui-sdk/react/segmented-control"
import { cva, type VariantProps } from "class-variance-authority"

import { useHaptics } from "./haptics.tsx"
import { cn } from "./lib/cn.ts"

const root = cva(
  "relative inline-flex isolate items-stretch rounded-md bg-field p-[3px] [--seg-inner:5px] data-disabled:opacity-45 data-[orientation=vertical]:flex-col",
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
 */
export function SegmentedControl({
  className,
  size,
  block,
  children,
  onValueChange,
  ...props
}: SegmentedControlProps) {
  const trigger = useHaptics()
  const change = useCallback<NonNullable<SegmentedControlProps["onValueChange"]>>(
    (value, details) => {
      trigger("selection")
      onValueChange?.(value, details)
    },
    [onValueChange, trigger]
  )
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

export function SegmentedControlItem({
  className,
  ...props
}: Omit<ComponentProps<typeof SegmentedControlItemPrimitive>, "className"> & {
  readonly className?: string
}) {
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
