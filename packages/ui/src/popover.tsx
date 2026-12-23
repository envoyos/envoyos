/**
 * Popover parts: a trigger, a floating panel with an optional arrow and close button, and its title and
 * description.
 * @stability unstable
 * @since 0.0.1
 */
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
import type { ComponentProps, ReactNode } from "react"

import { buttonVariants } from "./button.tsx"
import { XIcon } from "./icons.tsx"
import { useUiLabels } from "./labels.tsx"
import { type ClassNameProp, cn } from "./lib/cn.ts"
import { FloatingArrow } from "./lib/floating-arrow.tsx"
import { floatingSurface, iconCloseButton, POPUP_OFFSET, sheetPresentation } from "./lib/overlays-styles.ts"

type ButtonLook = VariantProps<typeof buttonVariants>

/**
 * Props for `Popover`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type PopoverProps = ComponentProps<typeof PopoverRoot>

/**
 * Becomes a swipeable sheet on small touch screens unless `presentation` says otherwise.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Popover({ presentation = "auto", ...props }: PopoverProps) {
  return <PopoverRoot presentation={presentation} {...props} />
}

/**
 * Props for `PopoverTrigger`. The button look props apply unless `render` or `bare` is set.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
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
 * @stability unstable
 * @category components
 * @since 0.0.1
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

/**
 * Props for `PopoverContent`. `arrow` points the panel at its trigger, and `showClose` adds a close button. Both
 * default to `false`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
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

/**
 * The floating panel. It keeps 12px from the viewport edges, and on small touch screens it becomes a bottom sheet
 * when the popover presents as one.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function PopoverContent({
  className,
  children,
  sideOffset = POPUP_OFFSET,
  collisionPadding = 12,
  arrow = false,
  showClose = false,
  ...props
}: PopoverContentProps) {
  const labels = useUiLabels()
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
            aria-label={labels.close ?? "Close"}
            className={cn(iconCloseButton, "top-2 end-2 size-7")}
          >
            <XIcon aria-hidden="true" className="size-3.5" strokeWidth={2.25} />
          </PopoverClosePrimitive>
        ) :
        null}
    </PopoverContentPrimitive>
  )
}

/**
 * An arrow that points the panel at its trigger. `PopoverContent` renders it for `arrow`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function PopoverArrow({ className }: { readonly className?: string }) {
  return (
    <PopoverArrowPrimitive
      className={cn(
        "text-popover data-[side=bottom]:-top-[7px] data-[side=left]:-right-[10px] data-[side=left]:rotate-90 data-[side=right]:-left-[10px] data-[side=right]:-rotate-90 data-[side=top]:-bottom-[7px] data-[side=top]:rotate-180",
        className
      )}
    >
      <FloatingArrow />
    </PopoverArrowPrimitive>
  )
}

/**
 * The popover's heading. It names the panel for assistive technology.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function PopoverTitle({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof PopoverTitlePrimitive>>) {
  return (
    <PopoverTitlePrimitive
      {...props}
      className={cn("text-base leading-5 font-semibold tracking-[-0.012em] text-fg", className)}
    />
  )
}

/**
 * Supporting text under the title. It describes the panel for assistive technology.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function PopoverDescription({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof PopoverDescriptionPrimitive>>) {
  return (
    <PopoverDescriptionPrimitive
      {...props}
      className={cn("mt-1 text-sm leading-5 text-fg-muted text-pretty", className)}
    />
  )
}

/**
 * Props for `PopoverClose`. The button look props apply unless `render` is set.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type PopoverCloseProps =
  & Omit<ComponentProps<typeof PopoverClosePrimitive>, "className">
  & ButtonLook
  & { readonly className?: string }

/**
 * Closes the popover. With `render`, the rendered element keeps its own look; `variant`, `size`, `shape`
 * and `block` apply only without it.
 * @stability unstable
 * @category components
 * @since 0.0.1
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
