/**
 * Side panel built on `Drawer`, with panel-friendly defaults.
 * @stability unstable
 * @since 0.0.1
 */
import type { ComponentProps } from "react"

import {
  Drawer,
  DrawerBody,
  DrawerClose,
  type DrawerCloseProps,
  DrawerContent,
  type DrawerContentProps,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger
} from "./drawer.tsx"
import { cn } from "./lib/cn.ts"

/**
 * Sheet is shadcn's name for a side panel. The kit's Drawer already is one (any edge, drag to dismiss,
 * stacking, focus trap), so Sheet only changes the defaults to suit panels: it opens from the right,
 * has a close button and no grabber, and its sides come in widths.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Sheet({ side = "right", ...props }: ComponentProps<typeof Drawer>) {
  return <Drawer side={side} {...props} />
}

/**
 * Opens the sheet. Same as `DrawerTrigger`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export const SheetTrigger = DrawerTrigger

const WIDTHS = {
  sm: "data-[side=left]:w-[min(320px,88vw)] data-[side=right]:w-[min(320px,88vw)]",
  md: "data-[side=left]:w-[min(400px,92vw)] data-[side=right]:w-[min(400px,92vw)]",
  lg: "data-[side=left]:w-[min(540px,94vw)] data-[side=right]:w-[min(540px,94vw)]"
} as const

/**
 * Props for `SheetContent`. `size` defaults to `md`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type SheetContentProps = DrawerContentProps & {
  /** Width of a left or right sheet. Top and bottom sheets size to their content. */
  readonly size?: keyof typeof WIDTHS
}

/**
 * The sheet surface. Unlike `DrawerContent` it shows a close button and no grabber by default, and left and right
 * sheets take a width from `size`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SheetContent({
  size = "md",
  showClose = true,
  grip = false,
  className,
  ...props
}: SheetContentProps) {
  return (
    <DrawerContent
      {...props}
      showClose={showClose}
      grip={grip}
      className={cn(WIDTHS[size], className)}
    />
  )
}

/**
 * Leaves room on the right for the close button.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SheetHeader({ className, ...props }: ComponentProps<"div">) {
  return <DrawerHeader {...props} className={cn("pe-14", className)} />
}

/**
 * Accessible name of the sheet. Same as `DrawerTitle`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export const SheetTitle = DrawerTitle

/**
 * Accessible description of the sheet. Same as `DrawerDescription`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export const SheetDescription = DrawerDescription

/**
 * Scrollable main region of a sheet. Same as `DrawerBody`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export const SheetBody = DrawerBody

/**
 * Side sheets put their buttons in a row at the end; top and bottom sheets stack them full width.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SheetFooter({ className, ...props }: ComponentProps<"div">) {
  return (
    <DrawerFooter
      {...props}
      className={cn(
        "group-data-[side=left]/drawer:flex-row group-data-[side=left]/drawer:justify-end group-data-[side=right]/drawer:flex-row group-data-[side=right]/drawer:justify-end",
        "group-data-[side=left]/drawer:shadow-[inset_0_1px_0_var(--color-hairline)] group-data-[side=right]/drawer:shadow-[inset_0_1px_0_var(--color-hairline)] group-data-[side=left]/drawer:pt-4 group-data-[side=right]/drawer:pt-4",
        className
      )}
    />
  )
}

/**
 * A close button for the footer. Full width only when you ask, unlike Drawer's.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SheetClose({ block = false, size = "md", ...props }: DrawerCloseProps) {
  return <DrawerClose {...props} block={block} size={size} />
}
