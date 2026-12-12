import { type ComponentProps, type ReactNode, useEffect, useRef } from "react"

import {
  Field as FieldPrimitive,
  FieldDescription as FieldDescriptionPrimitive,
  FieldError as FieldErrorPrimitive,
  FieldGroup as FieldGroupPrimitive,
  FieldLabel as FieldLabelPrimitive,
  FieldLegend as FieldLegendPrimitive,
  FieldSet as FieldSetPrimitive
} from "@ui-sdk/react/field"
import { CircleAlertIcon } from "lucide-react"
import { motion, useAnimate, useReducedMotion } from "motion/react"

import { useHaptics } from "./haptics.tsx"
import { cn } from "./lib/cn.ts"
import { ease } from "./lib/motion.ts"

const SHAKE = { x: [0, -4, 4, -3, 3, -1, 0] } as const
const SHAKE_TIMING = { duration: 0.32, ease: ease.inOut } as const
const ERROR_IN = {
  initial: { opacity: 0, y: -4, filter: "blur(2px)" },
  animate: { opacity: 1, y: 0, filter: "blur(0px)" },
  transition: { duration: 0.28, ease: ease.snappy }
} as const

export type FieldProps = Omit<ComponentProps<typeof FieldPrimitive>, "className"> & {
  readonly className?: string
}

/**
 * Label, control, description and error in a column. Turning `invalid` on shakes the field and
 * buzzes an error haptic, once per change.
 */
export function Field({ className, invalid, ...props }: FieldProps) {
  const [scope, animate] = useAnimate<HTMLDivElement>()
  const trigger = useHaptics()
  const reduced = useReducedMotion()
  const previous = useRef(invalid)

  useEffect(() => {
    const was = previous.current
    previous.current = invalid
    if (!invalid || was === invalid) {
      return
    }
    trigger("error")
    if (!reduced && scope.current) {
      void animate(scope.current, SHAKE, SHAKE_TIMING)
    }
  }, [animate, invalid, reduced, scope, trigger])

  return (
    <FieldPrimitive
      {...props}
      {...(invalid === undefined ? {} : { invalid })}
      ref={scope}
      className={cn("flex w-full flex-col gap-1.5", className)}
    />
  )
}

export function FieldLabel({
  className,
  ...props
}: Omit<ComponentProps<typeof FieldLabelPrimitive>, "className"> & {
  readonly className?: string
}) {
  return (
    <FieldLabelPrimitive
      {...props}
      className={cn(
        "flex items-center justify-between gap-2 text-sm leading-5 font-medium text-fg-muted transition-colors data-disabled:opacity-50 data-invalid:text-danger-fg",
        className
      )}
    />
  )
}

export function FieldDescription({
  className,
  ...props
}: Omit<ComponentProps<typeof FieldDescriptionPrimitive>, "className"> & {
  readonly className?: string
}) {
  return (
    <FieldDescriptionPrimitive
      {...props}
      className={cn(
        "text-[13px] leading-[18px] text-fg-subtle data-disabled:opacity-50",
        className
      )}
    />
  )
}

export function FieldError({
  className,
  children,
  ...props
}: Omit<ComponentProps<typeof FieldErrorPrimitive>, "className" | "children"> & {
  readonly className?: string
  readonly children?: ReactNode
}) {
  const reduced = useReducedMotion()
  return (
    <FieldErrorPrimitive
      {...props}
      className={cn("text-[13px] leading-[18px] font-medium text-danger-fg", className)}
    >
      {(state) => (
        <motion.span
          className="flex items-start gap-1.5"
          {...ERROR_IN}
          {...(reduced ? { initial: false } : {})}
        >
          <CircleAlertIcon
            aria-hidden="true"
            className="mt-px size-[15px] shrink-0"
            strokeWidth={2.25}
          />
          {children ?? state.message}
        </motion.span>
      )}
    </FieldErrorPrimitive>
  )
}

export function FieldSet({
  className,
  ...props
}: Omit<ComponentProps<typeof FieldSetPrimitive>, "className"> & { readonly className?: string }) {
  return <FieldSetPrimitive {...props} className={cn("flex min-w-0 flex-col gap-4", className)} />
}

export function FieldLegend({
  className,
  ...props
}: Omit<ComponentProps<typeof FieldLegendPrimitive>, "className"> & {
  readonly className?: string
}) {
  return (
    <FieldLegendPrimitive
      {...props}
      className={cn("mb-1 text-base font-semibold tracking-[-0.011em] text-fg", className)}
    />
  )
}

export function FieldGroup({
  className,
  ...props
}: Omit<ComponentProps<typeof FieldGroupPrimitive>, "className"> & {
  readonly className?: string
}) {
  return <FieldGroupPrimitive {...props} className={cn("flex flex-col gap-5", className)} />
}
