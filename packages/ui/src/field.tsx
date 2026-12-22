/**
 * Form field and its parts: label, description, error, and grouping elements. Wraps the UI SDK field.
 * @stability unstable
 * @since 0.0.1
 */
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
import { type ClassNameProp, cn } from "./lib/cn.ts"
import { cssBezier, ease, SHAKE } from "./lib/motion.ts"

// The Web Animations API runs both effects, so a form does not load the motion library.
const SHAKE_FRAMES: Array<Keyframe> = SHAKE.x.map((x) => ({ transform: `translateX(${x}px)` }))
const SHAKE_TIMING: KeyframeAnimationOptions = {
  duration: SHAKE.transition.duration * 1000,
  easing: cssBezier(SHAKE.transition.ease)
}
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

/**
 * Props for `Field`. `invalid` marks the field as failing validation.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type FieldProps = ClassNameProp<ComponentProps<typeof FieldPrimitive>>

/**
 * Label, control, description and error in a column. Turning `invalid` on shakes the field and
 * buzzes an error haptic, once per change.
 * @stability unstable
 * @category components
 * @since 0.0.1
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
      scope.current?.animate(SHAKE_FRAMES, SHAKE_TIMING)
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

/**
 * Label for the field's control. It dims when the field is disabled.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function FieldLabel({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof FieldLabelPrimitive>>) {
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

/**
 * Helper text under the control, linked to it for assistive technology.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function FieldDescription({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof FieldDescriptionPrimitive>>) {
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

/**
 * Error message for the field. It shows `children`, or the validation message when there are none, and fades in
 * unless the user prefers reduced motion.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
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

/**
 * Groups related fields in a `fieldset`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function FieldSet({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof FieldSetPrimitive>>) {
  return <FieldSetPrimitive {...props} className={cn("flex min-w-0 flex-col gap-4", className)} />
}

/**
 * Caption for a `FieldSet`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function FieldLegend({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof FieldLegendPrimitive>>) {
  return (
    <FieldLegendPrimitive
      {...props}
      className={cn("mb-1 text-base font-semibold tracking-[-0.011em] text-fg", className)}
    />
  )
}

/**
 * Stacks fields with space between them.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function FieldGroup({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof FieldGroupPrimitive>>) {
  return <FieldGroupPrimitive {...props} className={cn("flex flex-col gap-5", className)} />
}
