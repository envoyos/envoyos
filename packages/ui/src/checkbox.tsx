import { type ComponentProps, useCallback } from "react"

import {
  Checkbox as CheckboxPrimitive,
  CheckboxGroup as CheckboxGroupPrimitive,
  CheckboxIndicator
} from "@ui-sdk/react/checkbox"
import { motion } from "motion/react"

import { useHaptics } from "./haptics.tsx"
import { cn } from "./lib/cn.ts"
import { ease } from "./lib/motion.ts"

const DRAW = { duration: 0.1, ease: ease.snappy } as const
const DRAWN = { pathLength: 1, opacity: 1 } as const
const HIDDEN = { pathLength: 0, opacity: 0 } as const

function Mark({
  checked,
  indeterminate
}: {
  readonly checked: boolean
  readonly indeterminate: boolean
}) {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className="size-3">
      <motion.path
        d="M3.5 8.4 6.6 11.3 12.6 4.9"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={false}
        animate={checked ? DRAWN : HIDDEN}
        transition={DRAW}
      />
      <motion.path
        d="M4 8h8"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        initial={false}
        animate={indeterminate ? DRAWN : HIDDEN}
        transition={DRAW}
      />
    </svg>
  )
}

function renderMark(state: { readonly checked: boolean; readonly indeterminate: boolean }) {
  return <Mark checked={state.checked} indeterminate={state.indeterminate} />
}

export type CheckboxProps =
  & Omit<
    ComponentProps<typeof CheckboxPrimitive>,
    "className" | "children"
  >
  & {
    readonly className?: string
  }

/**
 * The tick draws itself in; the box pops from 90% while pressed. Wrap it in a `Label` with its text.
 * Inside a label it doesn't dim itself when disabled, since the label already dims the whole row.
 */
export function Checkbox({ className, onCheckedChange, ...props }: CheckboxProps) {
  const trigger = useHaptics()
  const change = useCallback<NonNullable<CheckboxProps["onCheckedChange"]>>(
    (checked, details) => {
      trigger("selection")
      onCheckedChange?.(checked, details)
    },
    [onCheckedChange, trigger]
  )
  return (
    <CheckboxPrimitive
      {...props}
      onCheckedChange={change}
      className={cn(
        "grid size-3.5 relative before:absolute before:inset-[-5px] pointer-coarse:size-5 shrink-0 place-items-center rounded-[3px] border border-icon bg-bg text-white dark:bg-transparent",
        "transition-[background-color,border-color,box-shadow,scale] duration-[80ms] ease-out focus-ring",
        "hover:border-[color-mix(in_srgb,var(--color-icon),var(--color-icon-strong)_35%)] active:duration-75",
        // The solid accent keeps the white tick readable in dark, where `accent` itself turns light.
        "data-checked:border-accent-solid data-checked:bg-accent-solid data-indeterminate:border-accent-solid data-indeterminate:bg-accent-solid",
        "aria-invalid:border-danger",
        "data-disabled:pointer-events-none data-disabled:not-in-[label]:opacity-45",
        className
      )}
    >
      <CheckboxIndicator keepMounted className="grid place-items-center">
        {renderMark}
      </CheckboxIndicator>
    </CheckboxPrimitive>
  )
}

export function CheckboxGroup({
  className,
  ...props
}: Omit<ComponentProps<typeof CheckboxGroupPrimitive>, "className"> & {
  readonly className?: string
}) {
  return <CheckboxGroupPrimitive {...props} className={cn("flex flex-col gap-3", className)} />
}
