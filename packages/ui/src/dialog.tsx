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
import { cn } from "./lib/cn.ts"
import { backdrop, dialogSurface, iconCloseButton } from "./lib/overlays-styles.ts"
import { MorphHeight } from "./morph.tsx"

type ButtonLook = VariantProps<typeof buttonVariants>

export type DialogProps = ComponentProps<typeof DialogRoot>

/** Centered on desktop, a swipeable sheet on small touch screens unless `presentation` says otherwise. */
export function Dialog({ presentation = "auto", ...props }: DialogProps) {
  return <DialogRoot presentation={presentation} {...props} />
}

export type DialogTriggerProps =
  & Omit<ComponentProps<typeof DialogTriggerPrimitive>, "className">
  & ButtonLook
  & { readonly className?: string }

export function DialogTrigger({
  className,
  variant,
  size,
  shape,
  block,
  ...props
}: DialogTriggerProps) {
  return (
    <DialogTriggerPrimitive
      {...props}
      className={cn(buttonVariants({ variant, size, shape, block }), className)}
    />
  )
}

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
    /** Animate height as the content changes, for multi-step trays. */
    readonly morph?: boolean
  }

export function DialogContent({
  className,
  children,
  showClose = true,
  morph = true,
  ...props
}: DialogContentProps) {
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
          <DialogClosePrimitive aria-label="Close" className={iconCloseButton}>
            <XIcon aria-hidden="true" className="size-4" strokeWidth={2.25} />
          </DialogClosePrimitive>
        ) :
        null}
    </div>
  )
  return (
    <>
      <DialogBackdrop className={backdrop} />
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

export function DialogHeader({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      {...props}
      className={cn(
        "flex shrink-0 flex-col items-center gap-1.5 px-14 py-5 text-center sm:items-start sm:ps-6 sm:text-start",
        className
      )}
    />
  )
}

export function DialogTitle({
  className,
  ...props
}: Omit<ComponentProps<typeof DialogTitlePrimitive>, "className"> & {
  readonly className?: string
}) {
  return (
    <DialogTitlePrimitive
      {...props}
      className={cn(
        "text-base leading-[22px] font-semibold tracking-[-0.016em] text-fg text-balance",
        className
      )}
    />
  )
}

export function DialogDescription({
  className,
  ...props
}: Omit<ComponentProps<typeof DialogDescriptionPrimitive>, "className"> & {
  readonly className?: string
}) {
  return (
    <DialogDescriptionPrimitive
      {...props}
      className={cn("text-sm leading-5 text-fg-muted text-pretty", className)}
    />
  )
}

export function DialogBody({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      {...props}
      className={cn("-mt-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pt-1 pb-4", className)}
    />
  )
}

export function DialogFooter({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      {...props}
      className={cn(
        "flex shrink-0 flex-col-reverse gap-2 px-6 pt-2 pb-6 sm:flex-row sm:justify-end sm:*:min-w-0",
        className
      )}
    />
  )
}

export type DialogCloseProps =
  & Omit<ComponentProps<typeof DialogClosePrimitive>, "className">
  & ButtonLook
  & { readonly className?: string }

export function DialogClose({
  className,
  variant = "secondary",
  size = "lg",
  shape,
  block = true,
  ...props
}: DialogCloseProps) {
  return (
    <DialogClosePrimitive
      {...props}
      className={cn(
        buttonVariants({ variant, size, shape, block }),
        "data-pending:opacity-70",
        className
      )}
    />
  )
}
