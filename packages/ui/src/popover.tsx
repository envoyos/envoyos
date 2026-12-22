import type { ComponentProps, ReactNode } from "react"

import {
  Popover as PopoverRoot,
  PopoverArrow as PopoverArrowPrimitive,
  PopoverClose as PopoverClosePrimitive,
  PopoverContent as PopoverContentPrimitive,
  PopoverDescription as PopoverDescriptionPrimitive,
  PopoverTitle as PopoverTitlePrimitive,
  PopoverTrigger as PopoverTriggerPrimitive
} from "@ui-sdk/react/popover"
import type { VariantProps } from "class-variance-authority"
import { XIcon } from "./icons.tsx"

import { buttonVariants } from "./button.tsx"
import { cn } from "./lib/cn.ts"
import { floatingSurface, iconCloseButton, POPUP_OFFSET, sheetPresentation } from "./lib/overlays-styles.ts"

type ButtonLook = VariantProps<typeof buttonVariants>

export type PopoverProps = ComponentProps<typeof PopoverRoot>

/** Becomes a swipeable sheet on small touch screens unless `presentation` says otherwise. */
export function Popover({ presentation = "auto", ...props }: PopoverProps) {
  return <PopoverRoot presentation={presentation} {...props} />
}

export type PopoverTriggerProps =
  & Omit<
    ComponentProps<typeof PopoverTriggerPrimitive>,
    "className"
  >
  & ButtonLook
  & {
    readonly className?: string
    /** Render as a plain element with no button look, for custom triggers. */
    readonly bare?: boolean
  }

/**
 * Opens the popover. With `render`, the rendered element keeps its own look; `variant`, `size`, `shape`
 * and `block` apply only without it.
 */
export function PopoverTrigger({
  className,
  variant = "secondary",
  size,
  shape,
  block,
  bare = false,
  ...props
}: PopoverTriggerProps) {
  return (
    <PopoverTriggerPrimitive
      {...props}
      className={cn(
        bare ? "outline-none focus-ring" : !props.render && buttonVariants({ variant, size, shape, block }),
        className
      )}
    />
  )
}

export type PopoverContentProps =
  & Omit<
    ComponentProps<typeof PopoverContentPrimitive>,
    "className" | "children"
  >
  & {
    readonly className?: string
    readonly children?: ReactNode
    readonly arrow?: boolean
    readonly showClose?: boolean
  }

export function PopoverContent({
  className,
  children,
  sideOffset = POPUP_OFFSET,
  collisionPadding = 12,
  arrow = false,
  showClose = false,
  ...props
}: PopoverContentProps) {
  return (
    <PopoverContentPrimitive
      {...props}
      sideOffset={sideOffset}
      collisionPadding={collisionPadding}
      className={cn(
        floatingSurface,
        sheetPresentation,
        "w-[300px] max-w-[calc(100vw-24px)] max-h-(--available-height) overflow-y-auto overscroll-contain rounded-xl p-4 text-[15px] leading-[21px]",
        "data-[presentation=sheet]:rounded-t-3xl data-[presentation=sheet]:p-6 data-[presentation=sheet]:pb-[max(24px,env(safe-area-inset-bottom))] data-[presentation=sheet]:transition-none",
        className
      )}
    >
      {arrow ? <PopoverArrow /> : null}
      {children}
      {showClose ?
        (
          <PopoverClosePrimitive
            aria-label="Close"
            className={cn(iconCloseButton, "top-2 right-2 size-7")}
          >
            <XIcon aria-hidden="true" className="size-3.5" strokeWidth={2.25} />
          </PopoverClosePrimitive>
        ) :
        null}
    </PopoverContentPrimitive>
  )
}

export function PopoverArrow({ className }: { readonly className?: string }) {
  return (
    <PopoverArrowPrimitive
      className={cn(
        "text-popover data-[side=bottom]:-top-[7px] data-[side=left]:-right-[10px] data-[side=left]:rotate-90 data-[side=right]:-left-[10px] data-[side=right]:-rotate-90 data-[side=top]:-bottom-[7px] data-[side=top]:rotate-180",
        className
      )}
    >
      {/* The stroke continues the surface's ring around the arrow; the fill hides the ring at its base. */}
      <svg width="16" height="8" viewBox="0 0 16 8" aria-hidden="true" className="block overflow-visible">
        <path
          d="M0 8c3 0 5-2 6.6-4.2a1.7 1.7 0 0 1 2.8 0C11 6 13 8 16 8"
          fill="currentColor"
          stroke="var(--color-border)"
        />
      </svg>
    </PopoverArrowPrimitive>
  )
}

export function PopoverTitle({
  className,
  ...props
}: Omit<ComponentProps<typeof PopoverTitlePrimitive>, "className"> & {
  readonly className?: string
}) {
  return (
    <PopoverTitlePrimitive
      {...props}
      className={cn("text-base leading-5 font-semibold tracking-[-0.012em] text-fg", className)}
    />
  )
}

export function PopoverDescription({
  className,
  ...props
}: Omit<ComponentProps<typeof PopoverDescriptionPrimitive>, "className"> & {
  readonly className?: string
}) {
  return (
    <PopoverDescriptionPrimitive
      {...props}
      className={cn("mt-1 text-sm leading-5 text-fg-muted text-pretty", className)}
    />
  )
}

export type PopoverCloseProps =
  & Omit<ComponentProps<typeof PopoverClosePrimitive>, "className">
  & ButtonLook
  & { readonly className?: string }

/**
 * Closes the popover. With `render`, the rendered element keeps its own look; `variant`, `size`, `shape`
 * and `block` apply only without it.
 */
export function PopoverClose({
  className,
  variant = "secondary",
  size = "sm",
  shape,
  block,
  ...props
}: PopoverCloseProps) {
  return (
    <PopoverClosePrimitive
      {...props}
      className={cn(!props.render && buttonVariants({ variant, size, shape, block }), className)}
    />
  )
}
