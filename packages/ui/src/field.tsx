import { type ComponentProps, type ReactNode, useCallback, useEffect, useRef } from "react"

import {
  Field as FieldPrimitive,
  FieldDescription as FieldDescriptionPrimitive,
  FieldError as FieldErrorPrimitive,
  FieldGroup as FieldGroupPrimitive,
  FieldLabel as FieldLabelPrimitive,
  FieldLegend as FieldLegendPrimitive,
  FieldSet as FieldSetPrimitive
} from "@ui-sdk/react/field"
import { CircleAlertIcon } from "./icons.tsx"

import { useHaptics } from "./haptics.tsx"
import { cn } from "./lib/cn.ts"
import { cssBezier, ease } from "./lib/motion.ts"

// The Web Animations API runs both effects, so a form does not load the motion library.
const SHAKE: Array<Keyframe> = [0, -4, 4, -3, 3, -1, 0].map((x) => ({ transform: `translateX(${x}px)` }))
const SHAKE_TIMING: KeyframeAnimationOptions = { duration: 320, easing: cssBezier(ease.inOut) }
const ERROR_IN: Array<Keyframe> = [
  { opacity: 0, transform: "translateY(-4px)", filter: "blur(2px)" },
  { opacity: 1, transform: "translateY(0)", filter: "blur(0px)" }
]
const ERROR_IN_TIMING: KeyframeAnimationOptions = { duration: 280, easing: cssBezier(ease.snappy) }

const prefersReducedMotion = () => globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false

// A stable ref callback runs once when the message mounts, not on every render.
const enterError = (element: HTMLSpanElement | null) => {
  if (element && !prefersReducedMotion()) element.animate(ERROR_IN, ERROR_IN_TIMING)
}

export type FieldProps = Omit<ComponentProps<typeof FieldPrimitive>, "className"> & {
  readonly className?: string
}

/**
 * Label, control, description and error in a column. Turning `invalid` on shakes the field and
 * buzzes an error haptic, once per change.
 */
export function Field({ className, invalid, ref, ...props }: FieldProps) {
  const scope = useRef<HTMLDivElement | null>(null)
  // The shake needs the element too, so a caller's ref is fed alongside the field's own.
  const attach = useCallback((element: HTMLDivElement | null) => {
    scope.current = element
    if (typeof ref === "function") ref(element)
    else if (ref) ref.current = element
  }, [ref])
  const trigger = useHaptics()
  const previous = useRef(invalid)

  useEffect(() => {
    const was = previous.current
    previous.current = invalid
    if (!invalid || was === invalid) {
      return
    }
    trigger("error")
    if (!prefersReducedMotion()) {
      scope.current?.animate(SHAKE, SHAKE_TIMING)
    }
  }, [invalid, trigger])

  return (
    <FieldPrimitive
      {...props}
      {...(invalid === undefined ? {} : { invalid })}
      ref={attach}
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
        "flex items-center justify-between gap-2 text-[13px] leading-5 font-medium text-fg-muted transition-colors data-disabled:opacity-50 data-invalid:text-danger-fg",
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
        "text-xs leading-4 text-fg-subtle data-disabled:opacity-50",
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
  return (
    <FieldErrorPrimitive
      {...props}
      className={cn("text-xs leading-4 font-medium text-danger-fg", className)}
    >
      {(state) => (
        <span
          ref={enterError}
          className="flex items-start gap-1.5"
        >
          <CircleAlertIcon
            aria-hidden="true"
            className="mt-px size-[15px] shrink-0"
            strokeWidth={2.25}
          />
          {children ?? state.message}
        </span>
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
