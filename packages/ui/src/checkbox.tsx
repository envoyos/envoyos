/**
 * A checkbox with an animated tick and a group wrapper.
 * @stability unstable
 * @since 0.0.1
 */
import {
  Checkbox as CheckboxPrimitive,
  CheckboxGroup as CheckboxGroupPrimitive,
  CheckboxIndicator
} from "@ui-sdk/react/checkbox"
import type { ComponentProps } from "react"

import { useHapticHandler } from "./haptics.tsx"
import { type ClassNameProp, cn } from "./lib/cn.ts"

// `pathLength` normalises each stroke to 1, so a dash offset of 1 hides it and 0 draws it in.
const stroke =
  "[stroke-dasharray:1] transition-[stroke-dashoffset,opacity] duration-100 ease-snappy motion-reduce:transition-none"
const drawn = "[stroke-dashoffset:0] opacity-100"
const hidden = "[stroke-dashoffset:1] opacity-0"

function Mark({
  checked,
  indeterminate
}: {
  readonly checked: boolean
  readonly indeterminate: boolean
}) {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className="size-3">
      <path
        d="M3.5 8.4 6.6 11.3 12.6 4.9"
        pathLength={1}
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={cn(stroke, checked ? drawn : hidden)}
      />
      <path
        d="M4 8h8"
        pathLength={1}
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        className={cn(stroke, indeterminate ? drawn : hidden)}
      />
    </svg>
  )
}

function renderMark(state: { readonly checked: boolean; readonly indeterminate: boolean }) {
  return <Mark checked={state.checked} indeterminate={state.indeterminate} />
}

/**
 * Props for `Checkbox`. Every primitive prop passes through except `children`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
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
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Checkbox({ className, onCheckedChange, ...props }: CheckboxProps) {
  const change = useHapticHandler("selection", onCheckedChange)

  return (
    <CheckboxPrimitive
      {...props}
      onCheckedChange={change}
      className={cn(
        "grid size-3.5 relative before:absolute before:inset-[-5px] pointer-coarse:size-5 shrink-0 place-items-center rounded-[3px] border border-icon bg-bg text-white dark:bg-transparent",
        "transition-[background-color,border-color,box-shadow,scale] duration-[80ms] ease-out focus-ring",
        "hover:not-data-checked:not-data-indeterminate:border-accent-solid active:duration-75",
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

/**
 * Stacks related checkboxes in a column and shares one value list between them.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function CheckboxGroup({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof CheckboxGroupPrimitive>>) {
  return <CheckboxGroupPrimitive {...props} className={cn("flex flex-col gap-3", className)} />
}
