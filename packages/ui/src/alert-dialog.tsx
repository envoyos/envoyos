import {
  type ComponentProps,
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState
} from "react"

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
import { TextMorph } from "torph/react"

import { buttonVariants } from "./button.tsx"
import { useHaptics } from "./haptics.tsx"
import { cn } from "./lib/cn.ts"
import { backdrop, dialogSurface } from "./lib/overlays-styles.ts"

export { createAlertDialogController, createConfirm } from "@ui-sdk/react/alert-dialog"

type ButtonLook = VariantProps<typeof buttonVariants>

export const AlertDialog = AlertDialogRoot

export type AlertDialogTriggerProps =
  & Omit<
    ComponentProps<typeof AlertDialogTriggerPrimitive>,
    "className"
  >
  & ButtonLook
  & { readonly className?: string }

/**
 * Opens the alert dialog. With `render`, the rendered element keeps its own look; `variant`, `size`, `shape`
 * and `block` apply only without it.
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

export type AlertDialogContentProps =
  & Omit<
    ComponentProps<typeof AlertDialogContentPrimitive>,
    "className" | "children"
  >
  & { readonly className?: string; readonly children?: ReactNode }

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

export function AlertDialogTitle({
  className,
  ...props
}: Omit<ComponentProps<typeof AlertDialogTitlePrimitive>, "className"> & {
  readonly className?: string
}) {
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

export function AlertDialogDescription({
  className,
  ...props
}: Omit<ComponentProps<typeof AlertDialogDescriptionPrimitive>, "className"> & {
  readonly className?: string
}) {
  return (
    <AlertDialogDescriptionPrimitive
      {...props}
      className={cn("text-[15px] leading-[23px] text-fg-muted text-pretty", className)}
    />
  )
}

export function AlertDialogFooter({ className, ...props }: ComponentProps<"div">) {
  return <div {...props} className={cn("flex shrink-0 flex-wrap items-center justify-end gap-2 p-5", className)} />
}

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

const HOLD_MS = 1500

type HoldPhase = "idle" | "holding" | "done"

/**
 * Hold the primary pointer, Space or Enter for 1.5 seconds to confirm.
 * Releasing early or losing focus cancels the hold.
 *
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AlertDialogHoldAction({
  className,
  label = "Hold to confirm",
  holdingLabel = "Keep holding",
  doneLabel = "Done",
  onConfirm
}: {
  readonly className?: string
  readonly label?: string
  readonly holdingLabel?: string
  readonly doneLabel?: string
  readonly onConfirm?: () => void
}) {
  const haptic = useHaptics()
  const [phase, setPhase] = useState<HoldPhase>("idle")
  const timer = useRef<number | undefined>(undefined)
  const close = useRef<HTMLButtonElement>(null)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const start = useCallback(() => {
    if (phase !== "idle") {
      return
    }

    haptic("light")
    setPhase("holding")
    timer.current = window.setTimeout(() => {
      setPhase("done")
      haptic("nudge")
      onConfirm?.()
      timer.current = window.setTimeout(() => close.current?.click(), 350)
    }, HOLD_MS)
  }, [haptic, onConfirm, phase])

  const cancel = useCallback(() => {
    if (phase !== "holding") {
      return
    }

    window.clearTimeout(timer.current)
    setPhase("idle")
  }, [phase])

  useEffect(() => {
    if (phase !== "holding") return

    window.addEventListener("blur", cancel)

    return () => window.removeEventListener("blur", cancel)
  }, [cancel, phase])

  const keyDown = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>) => {
      if ((event.key === " " || event.key === "Enter") && !event.repeat) {
        event.preventDefault()
        start()
      }
    },
    [start]
  )

  const keyUp = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>) => {
      if (event.key === " " || event.key === "Enter") {
        cancel()
      }
    },
    [cancel]
  )

  const text = phase === "idle" ? label : phase === "holding" ? holdingLabel : doneLabel

  return (
    <>
      <button
        type="button"
        aria-label={label}
        data-phase={phase}
        onPointerDown={(event) => {
          if (event.isPrimary && event.button === 0) start()
        }}
        onBlur={cancel}
        onPointerUp={cancel}
        onPointerLeave={cancel}
        onPointerCancel={cancel}
        onKeyDown={keyDown}
        onKeyUp={keyUp}
        onContextMenu={preventDefault}
        className={cn(
          "group/hold relative h-8 min-w-32 px-3 touch-none overflow-hidden rounded-full bg-danger-tint text-[13px] font-[550] text-danger-fg select-none focus-ring",
          "transition-[scale] duration-200 ease-snappy active:scale-[0.98]",
          className
        )}
      >
        <span className="relative">
          <TextMorph>{text}</TextMorph>
        </span>
        {/* The fill carries its own copy of the label, so the text is white exactly where the fill is. */}
        <span
          aria-hidden="true"
          className="absolute inset-0 grid place-items-center bg-danger text-white transition-[clip-path] duration-[250ms] ease-out [clip-path:inset(0_100%_0_0)] group-data-[phase=done]/hold:[clip-path:inset(0)] group-data-[phase=holding]/hold:[clip-path:inset(0)] group-data-[phase=holding]/hold:duration-[1500ms] group-data-[phase=holding]/hold:ease-linear rtl:[clip-path:inset(0_0_0_100%)] dark:bg-[color-mix(in_oklab,var(--color-danger)_85%,black)]"
        >
          <TextMorph>{text}</TextMorph>
        </span>
      </button>
      <AlertDialogClosePrimitive
        ref={close}
        value="confirm"
        tabIndex={-1}
        aria-hidden="true"
        className="sr-only"
      >
        Confirm
      </AlertDialogClosePrimitive>
    </>
  )
}

function preventDefault(event: { preventDefault: () => void }) {
  event.preventDefault()
}
