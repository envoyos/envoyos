import {
  type ComponentProps,
  type KeyboardEvent,
  type MouseEvent,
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
import { useUiLabels } from "./labels.tsx"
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
 * and `block` apply only without it. Unlike the other triggers, which default to `secondary`, it defaults to
 * `danger-soft`, because an alert dialog asks about something that can't be undone.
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
/** How long "Done" shows before the dialog closes. */
const CLOSE_MS = 350
/** A dialog still open this long after a confirm wants the button back, not a frozen "Done". */
const RESET_MS = 1000

type HoldPhase = "idle" | "holding" | "armed" | "done"

/**
 * Hold the primary pointer or Space for 1.5 seconds to confirm. Releasing early, losing focus or the
 * window losing focus cancels the hold.
 *
 * A click with no pointer behind it, which is what Enter, screen readers, voice control and switch
 * devices send, arms the button instead, and a second one confirms. A status region announces both
 * steps. Under reduced motion the button counts the seconds down instead of filling.
 *
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AlertDialogHoldAction({
  className,
  label,
  holdingLabel,
  armedLabel,
  doneLabel,
  onConfirm
}: {
  readonly className?: string
  readonly label?: string
  readonly holdingLabel?: string
  /** Shown after a click without a hold, until a second click confirms or focus leaves. */
  readonly armedLabel?: string
  readonly doneLabel?: string
  readonly onConfirm?: () => void
}) {
  const labels = useUiLabels()
  const haptic = useHaptics()
  const [phase, setPhase] = useState<HoldPhase>("idle")
  const [remaining, setRemaining] = useState(HOLD_MS / 1000)
  const timer = useRef<number | undefined>(undefined)
  const close = useRef<HTMLButtonElement>(null)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const finish = useCallback(() => {
    setPhase("done")
    haptic("nudge")
    onConfirm?.()
    timer.current = window.setTimeout(() => {
      close.current?.click()
      timer.current = window.setTimeout(() => setPhase("idle"), RESET_MS)
    }, CLOSE_MS)
  }, [haptic, onConfirm])

  const start = useCallback(() => {
    if (phase !== "idle" && phase !== "armed") {
      return
    }

    haptic("light")
    setPhase("holding")
    timer.current = window.setTimeout(finish, HOLD_MS)
  }, [finish, haptic, phase])

  const cancel = useCallback(() => {
    if (phase !== "holding") {
      return
    }

    window.clearTimeout(timer.current)
    setPhase("idle")
  }, [phase])

  const leave = useCallback(() => {
    if (phase === "armed") {
      setPhase("idle")
      return
    }

    cancel()
  }, [cancel, phase])

  useEffect(() => {
    if (phase !== "holding") return

    window.addEventListener("blur", cancel)

    return () => window.removeEventListener("blur", cancel)
  }, [cancel, phase])

  // The countdown that replaces the fill under reduced motion.
  useEffect(() => {
    if (phase !== "holding") return

    const startedAt = performance.now()
    const tick = () => setRemaining(Math.max(Math.ceil((HOLD_MS - (performance.now() - startedAt)) / 1000), 1))
    tick()
    const interval = window.setInterval(tick, 100)

    return () => window.clearInterval(interval)
  }, [phase])

  // A pointer holds instead, and its click carries a click count. Enter and assistive technology click with none.
  const click = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      if (event.detail !== 0) {
        return
      }

      if (phase === "idle") {
        haptic("light")
        setPhase("armed")
      } else if (phase === "armed") {
        finish()
      }
    },
    [finish, haptic, phase]
  )

  const keyDown = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>) => {
      // A held Enter repeats its click, which would arm and confirm at once.
      if (event.key === "Enter" && event.repeat) {
        event.preventDefault()
        return
      }

      if (event.key === " ") {
        event.preventDefault()
        if (!event.repeat) start()
      }
    },
    [start]
  )

  const keyUp = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>) => {
      if (event.key === " ") {
        // Space clicks on key up; the hold already decided.
        event.preventDefault()
        cancel()
      }
    },
    [cancel]
  )

  const text = phase === "idle" ?
    label ?? labels.holdToConfirm ?? "Hold to confirm" :
    phase === "holding" ?
    holdingLabel ?? labels.keepHolding ?? "Keep holding" :
    phase === "armed" ?
    armedLabel ?? labels.pressAgainToConfirm ?? "Press again to confirm" :
    doneLabel ?? labels.done ?? "Done"

  return (
    <>
      <button
        type="button"
        data-phase={phase}
        onPointerDown={(event) => {
          if (event.isPrimary && event.button === 0) start()
        }}
        onBlur={leave}
        onPointerUp={cancel}
        onPointerLeave={cancel}
        onPointerCancel={cancel}
        onClick={click}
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
          <span aria-hidden="true" className="hidden tabular group-data-[phase=holding]/hold:motion-reduce:inline">
            {` ${remaining}`}
          </span>
        </span>
        {/* The fill carries its own copy of the label, so the text is white exactly where the fill is. */}
        <span
          aria-hidden="true"
          className="absolute inset-0 grid place-items-center bg-danger text-white transition-[clip-path] duration-[250ms] ease-out [clip-path:inset(0_100%_0_0)] group-data-[phase=done]/hold:[clip-path:inset(0)] group-data-[phase=holding]/hold:[clip-path:inset(0)] group-data-[phase=holding]/hold:duration-[1500ms] group-data-[phase=holding]/hold:ease-linear motion-reduce:hidden rtl:[clip-path:inset(0_0_0_100%)] dark:bg-[color-mix(in_oklab,var(--color-danger)_85%,black)]"
        >
          <TextMorph>{text}</TextMorph>
        </span>
      </button>
      <span role="status" className="sr-only">
        {phase === "armed" || phase === "done" ? text : ""}
      </span>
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
