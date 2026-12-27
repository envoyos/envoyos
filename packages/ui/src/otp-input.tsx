/**
 * A one-time code input split into slots, with haptics and motion for success and error.
 * @stability unstable
 * @since 0.0.1
 */
import { OTPInput as OTPInputRoot, OTPInputGroup, OTPInputSeparator, OTPInputSlot } from "@ui-sdk/react/otp-input"
import { stagger, useAnimate, useReducedMotion } from "motion/react"
import { type ComponentProps, useCallback, useEffect, useMemo, useRef } from "react"

import { useHaptics } from "./haptics.tsx"
import { cn } from "./lib/cn.ts"
import { ease, SHAKE } from "./lib/motion.ts"

// `aria-invalid` lands on the hidden input, not the root, so invalid styles key off `:has()`. Class
// names stay literal so Tailwind finds them.
const SLOT = [
  "relative grid h-(--control-field-lg) w-9 min-w-7 place-items-center rounded-sm bg-field text-base font-medium tabular-nums text-fg shadow-hairline sm:h-(--control-touch) sm:w-10",
  "transition-[background-color,box-shadow,color] duration-200 ease-snappy",
  "data-active:z-10 data-active:bg-bg data-active:shadow-[inset_0_0_0_1px_var(--color-hairline),var(--shadow-focus)] dark:data-active:bg-field",
  "data-filled:animate-pop-in motion-reduce:animate-none",
  // Dark's valid-fg is a pale mint that reads grey on the tint, so a full code takes the brighter valid.
  "group-[[data-complete]:not(:has([aria-invalid=true]))]/otp:bg-valid-tint group-[[data-complete]:not(:has([aria-invalid=true]))]/otp:text-valid-fg dark:group-[[data-complete]:not(:has([aria-invalid=true]))]/otp:text-valid",
  "group-[[data-complete]:not(:has([aria-invalid=true]))]/otp:data-active:shadow-[0_0_0_2px_var(--color-bg),0_0_0_4px_var(--color-valid)]",
  "group-has-[[aria-invalid=true]]/otp:bg-danger-tint group-has-[[aria-invalid=true]]/otp:text-danger-fg",
  "group-has-[[aria-invalid=true]]/otp:shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--color-danger)_32%,transparent)]",
  "group-has-[[aria-invalid=true]]/otp:data-active:shadow-[0_0_0_2px_var(--color-bg),0_0_0_4px_var(--color-danger)]"
].join(" ")

const BOUNCE = { y: [0, -10, 0] }

/**
 * Props for `OTPInput`. `groups` sets the slots per group and defaults to `[3, 3]`. The code length is the sum of
 * the groups. The input defaults to numeric digits.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type OTPInputProps = Omit<ComponentProps<typeof OTPInputRoot>, "className" | "children"> & {
  readonly className?: string
  /** Slots per group; groups are split by a dash. Defaults to two groups of three. */
  readonly groups?: ReadonlyArray<number>
}

const DEFAULT_GROUPS = [3, 3] as const

/**
 * One native input behind the slots, so paste, autofill and undo just work. A full code hops the
 * slots in a wave and buzzes success; turning `aria-invalid` on shakes the row and buzzes an error.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function OTPInput({
  className,
  groups = DEFAULT_GROUPS,
  onValueCommit,
  ...props
}: OTPInputProps) {
  const trigger = useHaptics()
  const reduced = useReducedMotion()
  const [scope, animate] = useAnimate<HTMLDivElement>()
  const invalid = props["aria-invalid"] === true || props["aria-invalid"] === "true"
  const previous = useRef(invalid)

  useEffect(() => {
    const was = previous.current
    previous.current = invalid
    if (!invalid || was) {
      return
    }
    trigger("error")
    if (!reduced && scope.current) {
      void animate(scope.current, { x: SHAKE.x }, SHAKE.transition)
    }
  }, [animate, invalid, reduced, scope, trigger])

  const layout = useMemo(
    () =>
      groups.map((count, group) => {
        const start = groups.slice(0, group).reduce((sum, size) => sum + size, 0)

        return Array.from({ length: count }, (_, offset) => start + offset)
      }),
    [groups]
  )
  const maxLength = groups.reduce((sum, count) => sum + count, 0)
  const commit = useCallback<NonNullable<OTPInputProps["onValueCommit"]>>(
    (value, details) => {
      trigger("success")
      if (!reduced && scope.current) {
        void animate(
          "[data-slot=otp-input-slot]",
          BOUNCE,
          { duration: 0.15, ease: ease.swift, delay: stagger(0.015) }
        )
      }
      onValueCommit?.(value, details)
    },
    [animate, onValueCommit, reduced, scope, trigger]
  )

  return (
    <OTPInputRoot
      maxLength={maxLength}
      pattern="digits"
      inputMode="numeric"
      {...props}
      ref={scope}
      onValueCommit={commit}
      className={cn(
        // `max-w-full` lets the slots shrink (to 32px) in containers narrower than the row.
        "group/otp flex max-w-full items-center gap-2 data-disabled:opacity-50 sm:gap-3",
        className
      )}
    >
      {layout.map((indexes, groupIndex) => (
        <GroupWithSeparator key={indexes.join("-")} indexes={indexes} separator={groupIndex > 0} />
      ))}
    </OTPInputRoot>
  )
}

function renderSlot(state: { readonly char: string | null; readonly hasFakeCaret: boolean }) {
  return state.hasFakeCaret ?
    (
      <span
        aria-hidden="true"
        className="h-5 w-px animate-[pulse_1s_steps(1)_infinite] rounded-full bg-accent motion-reduce:animate-none"
      />
    ) :
    (
      state.char
    )
}

function GroupWithSeparator({
  indexes,
  separator
}: {
  readonly indexes: ReadonlyArray<number>
  readonly separator: boolean
}) {
  return (
    <>
      {separator ?
        (
          <OTPInputSeparator
            aria-hidden="true"
            className="h-0.5 w-2.5 shrink-0 rounded-full bg-field-2 sm:w-3"
          />
        ) :
        null}
      <OTPInputGroup className="flex min-w-0 gap-1.5">
        {indexes.map((index) => (
          <OTPInputSlot key={index} index={index} className={SLOT}>
            {renderSlot}
          </OTPInputSlot>
        ))}
      </OTPInputGroup>
    </>
  )
}
