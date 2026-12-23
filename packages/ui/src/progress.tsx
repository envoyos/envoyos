/**
 * A progress bar for a task and a step checklist for a multi-stage task.
 * @stability unstable
 * @since 0.0.1
 */
import {
  Progress as ProgressRoot,
  ProgressIndicator,
  ProgressLabel,
  ProgressTrack,
  ProgressValue
} from "@ui-sdk/react/progress"
import { cva, type VariantProps } from "class-variance-authority"
import { AnimatePresence, m, MotionConfig } from "motion/react"
import type { ComponentProps, ReactNode } from "react"

import { type UiLabels, useUiLabels } from "./labels.tsx"
import { type ClassNameProp, cn } from "./lib/cn.ts"
import { KitMotion } from "./lib/lazy-motion.tsx"
import { ease } from "./lib/motion.ts"
import { Spinner } from "./spinner.tsx"

const trackVariants = cva("relative w-full overflow-hidden rounded-full bg-field-2", {
  variants: {
    size: { sm: "h-1", md: "h-1.5", lg: "h-2.5" }
  },
  defaultVariants: { size: "md" }
})

const indicatorVariants = cva(
  "absolute inset-y-0 start-0 rounded-full transition-[width] duration-200 ease-snappy motion-reduce:transition-none",
  {
    variants: {
      // Only the running tones turn green at 100%: a failed or canceled task never reads as done.
      tone: {
        ink: "bg-ink data-complete:bg-valid",
        accent: "bg-accent data-complete:bg-valid",
        valid: "bg-valid",
        danger: "bg-danger",
        neutral: "bg-fg-faint"
      }
    },
    defaultVariants: { tone: "accent" }
  }
)

/**
 * Props for `Progress`. `size` is `sm`, `md` or `lg` and defaults to `md`. `tone` defaults to `accent`. `label`
 * names the bar, and `showValue` adds the formatted value beside it.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type ProgressProps =
  & ClassNameProp<Omit<ComponentProps<typeof ProgressRoot>, "children">>
  & VariantProps<typeof trackVariants>
  & VariantProps<typeof indicatorVariants>
  & {
    readonly label?: ReactNode
    /** Shows the formatted value beside the label. */
    readonly showValue?: boolean
  }

/**
 * `value={null}` is indeterminate: a short bar sweeps the track until a number arrives. `tone` sets the fill:
 * `accent` (default) and `ink` for a running task, which turn green when complete; `valid` for done;
 * `danger` for a failed task and `neutral` for a canceled one, which keep their colour at 100%.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Progress({
  label,
  showValue = false,
  size,
  tone,
  className,
  ...props
}: ProgressProps) {
  return (
    <ProgressRoot {...props} className={cn("flex w-full flex-col gap-2", className)}>
      {label || showValue ?
        (
          <div className="flex items-baseline justify-between gap-3 text-sm">
            {label ? <ProgressLabel className="font-medium text-fg">{label}</ProgressLabel> : <span />}
            {showValue ? <ProgressValue className="shrink-0 text-fg-muted tabular" /> : null}
          </div>
        ) :
        null}
      <ProgressTrack className={trackVariants({ size })}>
        <ProgressIndicator
          className={cn(
            indicatorVariants({ tone }),
            "data-indeterminate:w-2/5 data-indeterminate:animate-[progress-sweep_1.4s_var(--ease-in-out)_infinite]"
          )}
        />
      </ProgressTrack>
    </ProgressRoot>
  )
}

/**
 * Where a step is: waiting to start, running, finished, or failed.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type StepStatus = "pending" | "active" | "done" | "error"

/**
 * One row of `ProgressSteps`. `id` keys the row, and `status` picks its icon and its screen reader text.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Step {
  readonly id: string
  readonly label: ReactNode
  /** Right-aligned detail, like the network a step lands on. */
  readonly meta?: ReactNode
  readonly status: StepStatus
}

const POP_IN = { opacity: 0, scale: 0.96 } as const
const POP = { opacity: 1, scale: 1 } as const
const POP_OUT = { opacity: 0, scale: 0.96 } as const
const POP_SPRING = { duration: 0.15, ease: ease.swift } as const

function StepIcon({ status }: { readonly status: StepStatus }) {
  return (
    <span className="relative grid size-[22px] shrink-0 place-items-center">
      {/* Under reduced motion the icons cross-fade without the pop. */}
      <MotionConfig reducedMotion="user">
        <KitMotion>
          <AnimatePresence initial={false} mode="popLayout">
            <m.span
              key={status}
              initial={POP_IN}
              animate={POP}
              exit={POP_OUT}
              transition={POP_SPRING}
              className="absolute inset-0 grid place-items-center"
            >
              {status === "pending" ?
                <span className="size-[22px] rounded-full shadow-[inset_0_0_0_2px_var(--color-field-2)]" /> :
                null}
              {status === "active" ? <Spinner size={22} className="text-accent" /> : null}
              {status === "done" ?
                (
                  <span className="grid size-[22px] place-items-center rounded-full bg-valid-solid text-white">
                    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                      <path
                        d="M2.5 6.2 5 8.6l4.6-5.1"
                        stroke="currentColor"
                        strokeWidth="2"
                        fill="none"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                ) :
                null}
              {status === "error" ?
                (
                  <span className="grid size-[22px] place-items-center rounded-full bg-danger-solid text-[13px] leading-none font-bold text-white">
                    !
                  </span>
                ) :
                null}
            </m.span>
          </AnimatePresence>
        </KitMotion>
      </MotionConfig>
    </span>
  )
}

// Each status's label field and its English default.
const STATUS_TEXT = {
  pending: ["waiting", "Waiting"],
  active: ["inProgress", "In progress"],
  done: ["done", "Done"],
  error: ["failed", "Failed"]
} as const satisfies Record<StepStatus, readonly [keyof UiLabels, string]>

/**
 * The "Going live" checklist: each row moves from ring to spinner to a check that pops in.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ProgressSteps({
  steps,
  className,
  ...props
}: Omit<ComponentProps<"ol">, "children"> & { readonly steps: ReadonlyArray<Step> }) {
  const labels = useUiLabels()

  return (
    <ol {...props} className={cn("overflow-hidden rounded-xl bg-bg shadow-hairline", className)}>
      {steps.map((step) => (
        <li
          key={step.id}
          className="flex h-14 items-center gap-3 px-4 [&+&]:shadow-[inset_0_1px_0_var(--color-hairline)]"
        >
          <StepIcon status={step.status} />
          <span
            className={cn(
              "min-w-0 flex-1 truncate font-medium transition-colors duration-150",
              step.status === "pending" ? "text-fg-subtle" : "text-fg",
              step.status === "error" && "text-danger-fg"
            )}
          >
            {step.label}
            <span className="sr-only">, {labels[STATUS_TEXT[step.status][0]] ?? STATUS_TEXT[step.status][1]}</span>
          </span>
          {step.meta ? <span className="max-w-[40%] shrink-0 truncate text-sm text-fg-muted">{step.meta}</span> : null}
        </li>
      ))}
    </ol>
  )
}
