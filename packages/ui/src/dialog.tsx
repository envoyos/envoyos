/**
 * Modal dialog and its parts. Wraps the UI SDK dialog with the kit's surface, backdrop and close button.
 * @stability unstable
 * @since 0.0.1
 */
import type { ComponentProps, ReactNode } from "react"

import {
  Dialog as DialogRoot,
  DialogBackdrop,
  DialogClose as DialogClosePrimitive,
  DialogContent as DialogContentPrimitive,
  DialogDescription as DialogDescriptionPrimitive,
  DialogTitle as DialogTitlePrimitive,
  DialogTrigger as DialogTriggerPrimitive
} from "@ui-sdk/react/dialog"
import type { VariantProps } from "class-variance-authority"
import { XIcon } from "./icons.tsx"

import { buttonVariants } from "./button.tsx"
import { useUiLabels } from "./labels.tsx"
import { type ClassNameProp, cn } from "./lib/cn.ts"
import { backdrop, dialogSurface, iconCloseButton } from "./lib/overlays-styles.ts"
import { MorphHeight } from "./morph.tsx"

type ButtonLook = VariantProps<typeof buttonVariants>

/**
 * Props for `Dialog`. `presentation` defaults to `auto`.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export type DialogProps = ComponentProps<typeof DialogRoot>

/**
 * Centered on desktop, a swipeable sheet on small touch screens unless `presentation` says otherwise.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function Dialog({ presentation = "auto", ...props }: DialogProps) {
  return <DialogRoot presentation={presentation} {...props} />
}

/**
 * Props for `DialogTrigger`. Button look props apply only when `render` is not set.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export type DialogTriggerProps =
  & Omit<ComponentProps<typeof DialogTriggerPrimitive>, "className">
  & ButtonLook
  & { readonly className?: string }

/**
 * Opens the dialog. With `render`, the rendered element keeps its own look; `variant`, `size`, `shape`
 * and `block` apply only without it.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function DialogTrigger({
  className,
  variant = "secondary",
  size,
  shape,
  block,
  ...props
}: DialogTriggerProps) {
  return (
    <DialogTriggerPrimitive
      {...props}
      className={cn(!props.render && buttonVariants({ variant, size, shape, block }), className)}
    />
  )
}

/**
 * Props for `DialogContent`. `showClose`, `dimBackground` and `morph` all default to `true`.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export type DialogContentProps =
  & Omit<
    ComponentProps<typeof DialogContentPrimitive>,
    "className" | "children"
  >
  & {
    readonly className?: string
    readonly children?: ReactNode
    /** The corner close button. Hide it when the dialog must be answered. */
    readonly showClose?: boolean
    readonly dimBackground?: boolean
    /** Animate height as the content changes, for multi-step trays. */
    readonly morph?: boolean
  }

/**
 * The dialog surface with its backdrop and an optional close button labeled from the `close` UI label. By default
 * the height animates as content changes, and a long `DialogBody` scrolls inside the viewport cap.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function DialogContent({
  className,
  children,
  showClose = true,
  dimBackground = true,
  morph = true,
  ...props
}: DialogContentProps) {
  const labels = useUiLabels()
  // Capped here rather than on the surface so MorphHeight measures the capped height and a long
  // DialogBody scrolls instead of being clipped.
  const column = (
    <div className="flex max-h-[min(calc(100dvh-2rem),var(--available-height,100dvh))] min-h-0 flex-col">
      <span
        aria-hidden="true"
        className="absolute top-2 left-1/2 hidden h-[5px] w-9 -translate-x-1/2 rounded-full bg-field-2 group-data-[presentation=sheet]/dialog:block"
      />
      {children}
      {showClose ?
        (
          <DialogClosePrimitive aria-label={labels.close ?? "Close"} className={iconCloseButton}>
            <XIcon aria-hidden="true" className="size-4" strokeWidth={2.25} />
          </DialogClosePrimitive>
        ) :
        null}
    </div>
  )
  return (
    <>
      <DialogBackdrop className={cn(backdrop, !dimBackground && "bg-transparent")} />
      <DialogContentPrimitive
        {...props}
        className={cn(
          dialogSurface,
          "group/dialog",
          // On touch the sheet sets its own top inline, which beats `top-auto`; an auto top margin would
          // fight that, so only the horizontal margins stay auto (to centre the 520px cap).
          "data-[presentation=sheet]:top-auto data-[presentation=sheet]:bottom-0 data-[presentation=sheet]:mx-auto data-[presentation=sheet]:my-0 data-[presentation=sheet]:w-full data-[presentation=sheet]:max-w-[520px] data-[presentation=sheet]:rounded-t-3xl data-[presentation=sheet]:rounded-b-none data-[presentation=sheet]:pb-[env(safe-area-inset-bottom)] data-[presentation=sheet]:transition-none",
          className
        )}
      >
        {morph ? <MorphHeight>{column}</MorphHeight> : column}
      </DialogContentPrimitive>
    </>
  )
}

/**
 * Top section of a dialog. Leaves room at the end for the corner close button.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function DialogHeader({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      {...props}
      className={cn(
        "flex shrink-0 flex-col items-start gap-1.5 ps-5 pe-12 py-5 text-start",
        className
      )}
    />
  )
}

/**
 * Accessible name of the dialog.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function DialogTitle({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof DialogTitlePrimitive>>) {
  return (
    <DialogTitlePrimitive
      {...props}
      className={cn(
        "text-[15px] leading-[23px] font-semibold tracking-[-0.016em] text-fg text-balance",
        className
      )}
    />
  )
}

/**
 * Accessible description of the dialog.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function DialogDescription({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof DialogDescriptionPrimitive>>) {
  return (
    <DialogDescriptionPrimitive
      {...props}
      className={cn("text-sm leading-5 text-fg-muted text-pretty", className)}
    />
  )
}

/**
 * Scrollable main region of a dialog. It takes the space left between the header and the footer.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function DialogBody({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      {...props}
      className={cn("-mt-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-1 pb-4", className)}
    />
  )
}

/**
 * Action row at the bottom of a dialog. Stacks with the primary action last on small screens and aligns to the end
 * on wider ones.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function DialogFooter({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      {...props}
      className={cn(
        "flex shrink-0 flex-col-reverse gap-2 px-5 pt-2 pb-5 sm:flex-row sm:justify-end sm:*:min-w-0",
        className
      )}
    />
  )
}

/**
 * Props for `DialogClose`. Button look props apply only when `render` is not set.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export type DialogCloseProps =
  & Omit<ComponentProps<typeof DialogClosePrimitive>, "className">
  & ButtonLook
  & { readonly className?: string }

/**
 * Closes the dialog. With `render`, the rendered element keeps its own look; `variant`, `size`, `shape`
 * and `block` apply only without it.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function DialogClose({
  className,
  variant = "secondary",
  size = "lg",
  shape,
  block = false,
  ...props
}: DialogCloseProps) {
  return (
    <DialogClosePrimitive
      {...props}
      className={cn(
        !props.render && buttonVariants({ variant, size, shape, block }),
        "data-pending:opacity-70",
        className
      )}
    />
  )
}
