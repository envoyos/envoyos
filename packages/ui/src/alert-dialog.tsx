/**
 * A confirmation dialog for actions that can't be undone, built on the alert dialog primitive, with a danger-toned trigger and answer buttons.
 * @stability unstable
 * @since 0.0.1
 */
import { type ComponentProps, type ReactNode, useCallback } from "react"

import {
  AlertDialog as AlertDialogRoot,
  AlertDialogBackdrop,
  AlertDialogClose as AlertDialogClosePrimitive,
  AlertDialogContent as AlertDialogContentPrimitive,
  AlertDialogDescription as AlertDialogDescriptionPrimitive,
  AlertDialogTitle as AlertDialogTitlePrimitive,
  AlertDialogTrigger as AlertDialogTriggerPrimitive
} from "@ui-sdk/react/alert-dialog"
import type { VariantProps } from "class-variance-authority"

import { buttonVariants } from "./button.tsx"
import { useHaptics } from "./haptics.tsx"
import { type ClassNameProp, cn } from "./lib/cn.ts"
import { backdrop, dialogSurface } from "./lib/overlays-styles.ts"

export { createAlertDialogController, createConfirm } from "@ui-sdk/react/alert-dialog"
export { AlertDialogHoldAction } from "./alert-dialog-hold.tsx"

type ButtonLook = VariantProps<typeof buttonVariants>

/**
 * Groups the trigger and content of a dialog that asks the user to confirm or cancel. It holds the open state.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export const AlertDialog = AlertDialogRoot

/**
 * Props for `AlertDialogTrigger`. The `Button` look props apply only when `render` is not set.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export type AlertDialogTriggerProps =
  & Omit<
    ComponentProps<typeof AlertDialogTriggerPrimitive>,
    "className"
  >
  & ButtonLook
  & { readonly className?: string }

/**
 * Opens the alert dialog. With `render`, the rendered element keeps its own look; `variant`, `size`, `shape`
 * and `block` apply only without it. Unlike the other triggers, which default to `secondary`, it defaults to
 * `danger-soft`, because an alert dialog asks about something that can't be undone.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function AlertDialogTrigger({
  className,
  variant = "danger-soft",
  size,
  shape,
  block,
  ...props
}: AlertDialogTriggerProps) {
  return (
    <AlertDialogTriggerPrimitive
      {...props}
      className={cn(!props.render && buttonVariants({ variant, size, shape, block }), className)}
    />
  )
}

/**
 * Props for `AlertDialogContent`.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export type AlertDialogContentProps =
  & Omit<
    ComponentProps<typeof AlertDialogContentPrimitive>,
    "className" | "children"
  >
  & { readonly className?: string; readonly children?: ReactNode }

/**
 * The dialog surface. It renders its own backdrop and a panel at most 480px wide that scrolls when the content is taller than the viewport.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function AlertDialogContent({ className, children, ...props }: AlertDialogContentProps) {
  return (
    <>
      <AlertDialogBackdrop className={backdrop} />
      <AlertDialogContentPrimitive
        {...props}
        className={cn(dialogSurface, "w-[min(480px,calc(100%-2rem))] overflow-y-auto overscroll-contain", className)}
      >
        {children}
      </AlertDialogContentPrimitive>
    </>
  )
}

const MEDIA_TONE = {
  danger: "bg-danger-tint text-danger",
  warning: "bg-warning-tint text-warning-fg",
  neutral: "bg-field text-icon-strong"
} as const

/**
 * Top section of the dialog. `icon` is pinned at the start in a small tinted square colored by `tone` (`danger` by default), and the text indents to make room.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function AlertDialogHeader({
  className,
  icon,
  tone = "danger",
  children
}: {
  readonly className?: string
  readonly icon?: ReactNode
  readonly tone?: keyof typeof MEDIA_TONE
  readonly children?: ReactNode
}) {
  return (
    <div className={cn("relative flex shrink-0 flex-col gap-1.5 px-5 pt-5 text-start has-[>span]:ps-12", className)}>
      {icon ?
        (
          <span
            className={cn(
              "absolute start-5 top-5 grid size-6 place-items-center rounded-sm [&_svg]:size-4",
              MEDIA_TONE[tone]
            )}
          >
            {icon}
          </span>
        ) :
        null}
      {children}
    </div>
  )
}

/**
 * The dialog's accessible name. It is read when the dialog opens.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function AlertDialogTitle({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof AlertDialogTitlePrimitive>>) {
  return (
    <AlertDialogTitlePrimitive
      {...props}
      className={cn(
        "text-[15px] leading-[23px] font-semibold tracking-[-0.016em] text-ink text-balance",
        className
      )}
    />
  )
}

/**
 * The dialog's accessible description, read after the title.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function AlertDialogDescription({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof AlertDialogDescriptionPrimitive>>) {
  return (
    <AlertDialogDescriptionPrimitive
      {...props}
      className={cn("text-[15px] leading-[23px] text-fg-muted text-pretty", className)}
    />
  )
}

/**
 * Row for the answer buttons, aligned to the end. It wraps on narrow screens.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function AlertDialogFooter({ className, ...props }: ComponentProps<"div">) {
  return <div {...props} className={cn("flex shrink-0 flex-wrap items-center justify-end gap-2 p-5", className)} />
}

/**
 * Props for `AlertDialogCancel` and `AlertDialogAction`. The `Button` look props apply only when `render` is not set.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export type AlertDialogCloseProps =
  & Omit<
    ComponentProps<typeof AlertDialogClosePrimitive>,
    "className"
  >
  & ButtonLook
  & { readonly className?: string }

/**
 * The declining answer. With `render`, the rendered element keeps its own look; `variant`, `size`, `shape`
 * and `block` apply only without it.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function AlertDialogCancel({
  className,
  variant = "secondary",
  size = "lg",
  shape,
  block = false,
  ...props
}: AlertDialogCloseProps) {
  return (
    <AlertDialogClosePrimitive
      {...props}
      className={cn(!props.render && buttonVariants({ variant, size, shape, block }), className)}
    />
  )
}

/**
 * The agreeing answer. Its `value` is "confirm", which `createConfirm()` resolves `true` for. With `render`,
 * the rendered element keeps its own look; `variant`, `size`, `shape` and `block` apply only without it.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function AlertDialogAction({
  className,
  variant = "danger",
  size = "lg",
  shape,
  block = false,
  value = "confirm",
  ...props
}: AlertDialogCloseProps) {
  const haptic = useHaptics()
  const press = useCallback(() => haptic("nudge"), [haptic])
  return (
    <AlertDialogClosePrimitive
      {...props}
      value={value}
      onPointerDown={press}
      className={cn(
        !props.render && buttonVariants({ variant, size, shape, block }),
        "data-pending:opacity-70",
        className
      )}
    />
  )
}
