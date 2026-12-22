/**
 * The toast region, with the toast view and status icons it renders.
 * @stability unstable
 * @since 0.0.1
 */
import { type ComponentProps, type ReactNode, useEffect, useRef } from "react"

import {
  Toast,
  ToastAction,
  ToastClose,
  type ToastData,
  ToastDescription,
  ToastRegion,
  ToastTitle,
  type ToastType
} from "@ui-sdk/react/toast"
import { AnimatePresence, motion, MotionConfig } from "motion/react"
import { CheckIcon, XIcon } from "./icons.tsx"

import { useHaptics } from "./haptics.tsx"
import { useUiLabels } from "./labels.tsx"
import { cn } from "./lib/cn.ts"
import { Spinner } from "./spinner.tsx"

export { createToaster, toast } from "@ui-sdk/react/toast"

const ICON_MOTION = {
  initial: { opacity: 0, scale: 0.96 },
  animate: { opacity: 1, scale: 1 },
  exit: { opacity: 0, scale: 0.96 },
  transition: { duration: 0.1 }
} as const

// Filled status badges: a solid circle with a white glyph, which reads on both themes' surfaces.
const ICON_BADGE: Partial<
  Record<ToastType, { readonly className: string; readonly icon: ReactNode }>
> = {
  success: { className: "bg-valid-solid", icon: <CheckIcon strokeWidth={3.25} /> },
  error: { className: "bg-danger-solid", icon: <XIcon strokeWidth={3.25} /> },
  warning: { className: "bg-warning-solid", icon: <ExclamationGlyph /> },
  info: { className: "bg-info-solid", icon: <InfoGlyph /> }
}

/** A bare "!", drawn on the same 24px grid as the icons. */
function ExclamationGlyph() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3.25} strokeLinecap="round">
      <path d="M12 5v9" />
      <path d="M12 19.5h.01" />
    </svg>
  )
}

/** A bare "i", the "!" turned over. */
function InfoGlyph() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3.25} strokeLinecap="round">
      <path d="M12 4.5h.01" />
      <path d="M12 10v9" />
    </svg>
  )
}

function ToastIcon({ type }: { readonly type: ToastType }) {
  const badge = ICON_BADGE[type]
  const visible = type === "loading" || badge !== undefined
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative grid shrink-0 place-items-center transition-[width,margin] duration-150 ease-snappy",
        visible ? "me-0 w-4" : "-me-2 w-0"
      )}
    >
      {/* The icon swap fades in place for readers who ask for reduced motion. */}
      <MotionConfig reducedMotion="user">
        <AnimatePresence mode="popLayout" initial={false}>
          {type === "loading" ?
            (
              <motion.span
                key="loading"
                {...ICON_MOTION}
                className="grid size-4 place-items-center text-icon-strong"
              >
                <Spinner size={16} />
              </motion.span>
            ) :
            badge ?
            (
              <motion.span
                key={type}
                {...ICON_MOTION}
                className={cn(
                  "grid size-4 place-items-center rounded-full text-white [&_svg]:size-3",
                  badge.className
                )}
              >
                {badge.icon}
              </motion.span>
            ) :
            null}
        </AnimatePresence>
      </MotionConfig>
    </span>
  )
}

function ToastView({ data }: { readonly data: ToastData<ReactNode> }) {
  const type = data.type ?? "default"
  const haptic = useHaptics()
  const labels = useUiLabels()
  // Starts empty, so a toast created as a success or an error buzzes when it first appears.
  const previous = useRef<ToastType | undefined>(undefined)

  useEffect(() => {
    if (previous.current === type) {
      return
    }
    previous.current = type
    if (type === "success") {
      haptic("success")
    } else if (type === "error") {
      haptic("error")
    }
  }, [haptic, type])

  return (
    <Toast
      className={cn(
        "pointer-events-auto absolute inset-x-0 bottom-0 mx-auto w-full max-w-full group-data-[align=start]/toasts:ms-0 group-data-[align=end]/toasts:me-0 popup-surface overflow-hidden rounded-xl py-[0.5px] bg-popover text-fg shadow-popover outline-none select-none focus-visible:shadow-focus",
        "h-(--toast-height) [--y:calc(var(--toast-index)*-10px)] [scale:calc(1-var(--toast-index)*0.05)] [translate:var(--toast-swipe-x,0px)_calc(var(--y)+var(--toast-swipe-y,0px))] [z-index:calc(100-var(--toast-index))]",
        "transition-[translate,scale,opacity,height] duration-200 ease-snappy",
        "not-data-front:not-data-expanded:h-(--toast-front-height) data-expanded:[--y:calc(-1*(var(--toast-offset)+var(--toast-index)*10px))] data-expanded:[scale:1]",
        "data-starting-style:transition-none data-starting-style:data-front:[--y:calc(100%+24px)] data-ending-style:opacity-0 data-starting-style:not-data-front:opacity-0",
        "data-swiping:transition-none motion-reduce:transition-opacity"
      )}
    >
      <div className="flex items-start gap-2 px-3 py-3">
        <ToastIcon type={type} />
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2">
          <div className="min-w-0 max-w-[22rem] flex-auto [overflow-wrap:anywhere]">
            <ToastTitle className="text-[13px] leading-4 font-normal tracking-[-0.01em]" />
            <ToastDescription className="mt-1 text-[13px] leading-[18px] text-fg-muted" />
          </div>
          <ToastAction className="ms-auto min-h-8 max-w-full rounded-sm bg-ink px-2.5 py-1 text-xs leading-5 font-medium text-on-ink [overflow-wrap:anywhere] hover:bg-ink-hover focus-ring data-pending:opacity-60" />
        </div>
        <ToastClose
          aria-label={labels.close ?? "Close"}
          className="relative -me-1 grid size-6 shrink-0 place-items-center rounded-sm text-icon hover:bg-hover hover:text-fg focus-ring pointer-coarse:before:absolute pointer-coarse:before:-inset-2.5"
        >
          <XIcon aria-hidden="true" className="size-3.5" strokeWidth={2.25} />
        </ToastClose>
      </div>
    </Toast>
  )
}

function renderToast(data: ToastData<ReactNode>) {
  return <ToastView data={data} />
}

/**
 * Props for `Toaster`. `side` defaults to `bottom`, `align` to `end`, `maxVisible` to 3 and `expanded` to `true`.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export type ToasterProps = Omit<ComponentProps<typeof ToastRegion>, "children" | "className"> & {
  readonly className?: string
}

/**
 * Mount once. Keep stacked messages apart so wider ones remain readable.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function Toaster({
  className,
  side = "bottom",
  align = "end",
  maxVisible = 3,
  expanded = true,
  ...props
}: ToasterProps) {
  return (
    <ToastRegion
      {...props}
      side={side}
      align={align}
      maxVisible={maxVisible}
      expanded={expanded}
      className={cn(
        "group/toasts pointer-events-none fixed z-[60] w-[min(384px,calc(100vw-32px))] h-(--toast-front-height) transition-[height] duration-200 ease-snappy",
        "data-[side=bottom]:bottom-[max(24px,env(safe-area-inset-bottom))] data-[side=top]:top-5",
        "data-[align=center]:left-1/2 data-[align=center]:-translate-x-1/2 data-[align=end]:right-4 sm:data-[align=end]:right-6 data-[align=start]:left-4 sm:data-[align=start]:left-6",
        "data-expanded:h-[calc(var(--toast-stack-height)+(var(--toast-count)-1)*10px)]",
        className
      )}
    >
      {renderToast}
    </ToastRegion>
  )
}
