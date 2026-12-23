/**
 * Radio buttons and radio cards. Wraps the UI SDK radio.
 * @stability unstable
 * @since 0.0.1
 */
import { Radio as RadioPrimitive, RadioGroup as RadioGroupPrimitive, RadioIndicator } from "@ui-sdk/react/radio"
import type { ComponentProps, ReactNode } from "react"

import { useHapticHandler } from "./haptics.tsx"
import { type ClassNameProp, cn } from "./lib/cn.ts"

/**
 * Props for `RadioGroup`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type RadioGroupProps = ClassNameProp<ComponentProps<typeof RadioGroupPrimitive>>

/**
 * Stacks radios in a column. Changing the value plays a selection haptic before `onValueChange`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RadioGroup({ className, onValueChange, ...props }: RadioGroupProps) {
  const change = useHapticHandler("selection", onValueChange)

  return (
    <RadioGroupPrimitive
      {...props}
      onValueChange={change}
      className={cn("flex flex-col gap-3", className)}
    />
  )
}

const DOT =
  "block size-1.5 rounded-full bg-white transition-[scale,opacity] duration-100 ease-swift starting:scale-95 starting:opacity-0 ending:scale-95 ending:opacity-0 ending:duration-150 ending:ease-out"

/**
 * Props for `Radio`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type RadioProps = Omit<ComponentProps<typeof RadioPrimitive>, "className" | "children"> & {
  readonly className?: string
}

/**
 * The dot overshoots in from nothing. Wrap it in a `Label` with its text.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Radio({ className, ...props }: RadioProps) {
  return (
    <RadioPrimitive
      {...props}
      className={cn(
        "relative grid size-4 shrink-0 place-items-center rounded-full before:absolute before:inset-[-4px] border-[1.5px] border-icon bg-bg dark:bg-transparent hover:not-data-checked:border-accent-solid",
        "transition-[background-color,border-color,box-shadow,scale] duration-200 ease-snappy focus-ring",
        "hover:border-[color-mix(in_srgb,var(--color-icon),var(--color-icon-strong)_35%)] active:duration-75",
        "data-checked:border-accent-solid data-checked:bg-accent-solid aria-invalid:border-danger",
        "data-disabled:pointer-events-none data-disabled:not-in-[label]:opacity-45",
        className
      )}
    >
      <RadioIndicator className={DOT} />
    </RadioPrimitive>
  )
}

/**
 * Props for `RadioCard`. `icon` leads the row and `trailing` ends it.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type RadioCardProps = RadioProps & {
  readonly title: ReactNode
  readonly description?: ReactNode
  /** Anything on the right, like a price. */
  readonly trailing?: ReactNode
  readonly icon?: ReactNode
}

/**
 * A whole row that picks, like a network list. The ring settles on the checked card.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RadioCard({
  className,
  title,
  description,
  trailing,
  icon,
  ...props
}: RadioCardProps) {
  return (
    <RadioPrimitive
      {...props}
      className={cn(
        "group/card flex w-full min-w-0 items-center gap-3 rounded-lg bg-action px-4 py-3.5 text-start shadow-hairline",
        // A whole card neither fills nor shrinks on hover or press; its ring darkens instead.
        "transition-[box-shadow,background-color] duration-200 ease-snappy not-data-checked:hover:shadow-[0_0_0_1px_color-mix(in_srgb,var(--color-ink)_16%,transparent)] focus-ring",
        "focus-visible:shadow-[inset_0_0_0_1px_var(--color-border),var(--shadow-focus)]",
        "data-checked:bg-accent-50 data-checked:shadow-[inset_0_0_0_1.5px_var(--color-accent)]",
        // The checked ring would hide the focus ring, so a focused checked card draws both.
        "data-checked:focus-visible:shadow-[inset_0_0_0_1.5px_var(--color-accent),var(--shadow-focus)]",
        "data-disabled:pointer-events-none data-disabled:opacity-45",
        className
      )}
    >
      {icon ? <span className="grid shrink-0 place-items-center">{icon}</span> : null}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate font-medium text-fg">{title}</span>
        {description ? <span className="text-[13px] text-fg-subtle">{description}</span> : null}
      </span>
      {trailing ? <span className="shrink-0 text-[15px] text-fg-muted tabular">{trailing}</span> : null}
      <span className="grid size-4 shrink-0 place-items-center rounded-full border-[1.5px] border-icon transition-[background-color,border-color] duration-200 group-hover/card:border-icon-strong group-data-checked/card:border-accent-solid group-data-checked/card:bg-accent-solid">
        <RadioIndicator className={DOT} />
      </span>
    </RadioPrimitive>
  )
}
