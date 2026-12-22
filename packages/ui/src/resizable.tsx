/**
 * Resizable panels separated by draggable handles.
 * @stability unstable
 * @since 0.0.1
 */
import type { ComponentProps } from "react"

import {
  Resizable as ResizableRoot,
  ResizableHandle as ResizableHandlePrimitive,
  ResizablePanel as ResizablePanelPrimitive
} from "@ui-sdk/react/resizable"

import { type ClassNameProp, cn } from "./lib/cn.ts"

/**
 * Root that lays its panels out side by side, or stacked when its orientation is vertical. It fills its parent.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Resizable({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof ResizableRoot>>) {
  return (
    <ResizableRoot
      {...props}
      className={cn(
        "flex size-full overflow-hidden data-[orientation=vertical]:flex-col",
        className
      )}
    />
  )
}

/**
 * One panel in a `Resizable` group. It clips its content.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ResizablePanel({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof ResizablePanelPrimitive>>) {
  return <ResizablePanelPrimitive {...props} className={cn("min-w-0 overflow-hidden", className)} />
}

/**
 * A hairline with a grip that appears on hover and turns accent while dragging.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ResizableHandle({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof ResizableHandlePrimitive>>) {
  return (
    <ResizableHandlePrimitive
      {...props}
      className={cn(
        "group/handle relative z-10 flex shrink-0 touch-none items-center justify-center bg-border outline-none",
        "data-[orientation=horizontal]:w-px data-[orientation=horizontal]:cursor-col-resize data-[orientation=vertical]:h-px data-[orientation=vertical]:cursor-row-resize",
        "before:absolute before:content-[''] data-[orientation=horizontal]:before:inset-y-0 data-[orientation=horizontal]:before:-inset-x-2 data-[orientation=vertical]:before:inset-x-0 data-[orientation=vertical]:before:-inset-y-2",
        className
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "shrink-0 rounded-full bg-fg-faint opacity-0 shadow-knob transition-[opacity,background-color,scale] duration-200 ease-swift",
          // Touch screens can't hover, so the grip stays visible there.
          "pointer-coarse:opacity-100 group-hover/handle:opacity-100 group-focus-visible/handle:opacity-100 group-focus-visible/handle:bg-accent group-data-dragging/handle:scale-110 group-data-dragging/handle:bg-accent group-data-dragging/handle:opacity-100",
          "group-data-[orientation=horizontal]/handle:h-8 group-data-[orientation=horizontal]/handle:w-1.5 group-data-[orientation=vertical]/handle:h-1.5 group-data-[orientation=vertical]/handle:w-8"
        )}
      />
    </ResizableHandlePrimitive>
  )
}
