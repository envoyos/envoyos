/**
 * A date field with a calendar popup, built from an input, a trigger, a clear button and optional presets.
 * @stability unstable
 * @since 0.0.1
 */
import {
  DatePicker as DatePickerRoot,
  DatePickerClear as DatePickerClearPrimitive,
  DatePickerContent as DatePickerContentPrimitive,
  DatePickerInput as DatePickerInputPrimitive,
  DatePickerPreset as DatePickerPresetPrimitive,
  DatePickerTrigger as DatePickerTriggerPrimitive
} from "@ui-sdk/react/date-picker"
import { type ComponentProps, createContext, type ReactNode, use } from "react"

import { CalendarBody } from "./calendar.tsx"
import { useHapticHandler } from "./haptics.tsx"
import { CalendarIcon, XIcon } from "./icons.tsx"
import { useUiLabels } from "./labels.tsx"
import { type ClassNameProp, cn } from "./lib/cn.ts"
import { FieldAnchorProvider, useFieldAnchor } from "./lib/field-anchor.tsx"
import { floatingSurface, POPUP_OFFSET } from "./lib/overlays-styles.ts"
import { fieldFocusWithin, fieldHover } from "./lib/select-styles.ts"

type RootProps = ComponentProps<typeof DatePickerRoot>
// Whether the picker selects a range, for the calendar grid's range styling.
const RangeContext = createContext(false)

/**
 * Props for `DatePicker`. `mode="range"` selects a range.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type DatePickerProps = ClassNameProp<Omit<RootProps, "children">> & {
  readonly children?: ReactNode
}

/**
 * The field shell: inputs, then the clear and calendar buttons. The calendar anchors to the whole shell.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DatePicker(props: DatePickerProps) {
  return (
    <FieldAnchorProvider>
      <DatePickerField {...props} />
    </FieldAnchorProvider>
  )
}

function DatePickerField({ className, onValueChange, children, ...props }: DatePickerProps) {
  const anchor = useFieldAnchor()
  const change = useHapticHandler("selection", onValueChange)

  return (
    <DatePickerRoot
      {...props}
      ref={anchor?.setField}
      onValueChange={change}
      className={cn(
        "group/picker flex h-8 pointer-coarse:h-11 w-full max-w-80 min-w-0 items-center gap-1 rounded-md bg-panel shadow-hairline ps-2.5 pe-1 text-fg transition-[background-color,box-shadow] duration-150",
        fieldHover,
        fieldFocusWithin,
        "data-invalid:bg-danger-tint/70 data-invalid:shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--color-danger)_32%,transparent)]",
        "data-invalid:focus-within:shadow-[0_0_0_2px_var(--color-bg),0_0_0_4px_var(--color-danger)]",
        "data-disabled:pointer-events-none data-disabled:opacity-50",
        className
      )}
    >
      <RangeContext value={props.mode === "range"}>{children}</RangeContext>
    </DatePickerRoot>
  )
}

/**
 * A text input for typing a date. Use two inside a range picker, with `DatePickerSeparator` between.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DatePickerInput({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof DatePickerInputPrimitive>>) {
  return (
    <DatePickerInputPrimitive
      {...props}
      className={cn(
        "h-full min-w-0 flex-1 bg-transparent text-[13px] pointer-coarse:text-base tabular outline-none placeholder:text-fg-subtle",
        className
      )}
    />
  )
}

/**
 * A dash between the start and end inputs of a range. It is hidden from screen readers.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DatePickerSeparator() {
  return (
    <span aria-hidden="true" className="px-1 text-fg-subtle">
      –
    </span>
  )
}

const iconButton =
  "grid size-6 pointer-coarse:size-9 shrink-0 place-items-center rounded-sm text-icon-strong outline-none transition-[background-color,color,scale,opacity] duration-150 hover:bg-hover hover:text-ink focus-ring"

/**
 * An icon button that opens the calendar. Its label defaults to the `chooseDate` label, "Choose date".
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DatePickerTrigger({
  className,
  ...props
}: ClassNameProp<Omit<ComponentProps<typeof DatePickerTriggerPrimitive>, "children">>) {
  const labels = useUiLabels()

  return (
    <DatePickerTriggerPrimitive
      aria-label={labels.chooseDate ?? "Choose date"}
      {...props}
      className={cn(
        iconButton,
        "group-data-open/picker:bg-pressed group-data-open/picker:text-accent",
        className
      )}
    >
      <CalendarIcon aria-hidden="true" className="size-4" />
    </DatePickerTriggerPrimitive>
  )
}

/**
 * An icon button that clears the value. It stays invisible while the field is empty, and its label defaults to the
 * `clearDate` label, "Clear date".
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DatePickerClear({
  className,
  ...props
}: ClassNameProp<Omit<ComponentProps<typeof DatePickerClearPrimitive>, "children">>) {
  const labels = useUiLabels()

  return (
    <DatePickerClearPrimitive
      aria-label={labels.clearDate ?? "Clear date"}
      {...props}
      className={cn(
        iconButton,
        "data-empty:invisible",
        className
      )}
    >
      <XIcon aria-hidden="true" className="size-4" />
    </DatePickerClearPrimitive>
  )
}

/**
 * Props for `DatePickerContent`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type DatePickerContentProps =
  & ClassNameProp<
    Omit<ComponentProps<typeof DatePickerContentPrimitive>, "children">
  >
  & {
    /** Presets shown in a column beside the calendar. */
    readonly presets?: ReactNode
  }

/**
 * The popup with the calendar, anchored to the whole field and aligned to its start. In a range picker the calendar selects a range. `presets` sits beside it, or above it on narrow screens.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DatePickerContent({
  className,
  presets,
  sideOffset = POPUP_OFFSET,
  align = "start",
  ...props
}: DatePickerContentProps) {
  const field = useFieldAnchor()?.field
  const range = use(RangeContext)

  return (
    <DatePickerContentPrimitive
      {...(field ? { anchor: field } : {})}
      {...props}
      sideOffset={sideOffset}
      align={align}
      className={cn(
        floatingSurface,
        "shadow-(--shadow-popover) flex max-w-[calc(100vw-2rem)] flex-col gap-2 rounded-xl p-3 sm:flex-row",
        className
      )}
    >
      {presets ?
        (
          <div className="-mx-1 flex gap-0.5 overflow-x-auto border-b border-hairline px-1 pb-2 sm:mx-0 sm:w-36 sm:flex-col sm:overflow-visible sm:border-e sm:border-b-0 sm:px-0 sm:pe-2 sm:pb-0">
            {presets}
          </div>
        ) :
        null}
      <div className="grid grid-cols-[auto_1fr_auto] items-center gap-y-3">
        <CalendarBody range={range} size="md" />
      </div>
    </DatePickerContentPrimitive>
  )
}

/**
 * A button in the presets column that sets a ready-made date or range. It shows a selected style while its value is chosen.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DatePickerPreset({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof DatePickerPresetPrimitive>>) {
  return (
    <DatePickerPresetPrimitive
      {...props}
      className={cn(
        "flex h-9 shrink-0 items-center rounded-sm px-2.5 text-start text-sm font-medium whitespace-nowrap text-fg-muted outline-none transition-colors hover:bg-hover hover:text-ink focus-ring data-selected:bg-pressed data-selected:text-ink",
        className
      )}
    />
  )
}
