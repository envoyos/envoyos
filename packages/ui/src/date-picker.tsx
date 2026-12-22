import { type ComponentProps, createContext, type ReactNode, use, useCallback } from "react"

import {
  CalendarDay,
  CalendarGrid,
  CalendarHeading,
  CalendarNext,
  CalendarPrevious,
  CalendarWeekday,
  CalendarWeekdays,
  CalendarWeeks,
  DatePicker as DatePickerRoot,
  DatePickerClear as DatePickerClearPrimitive,
  DatePickerContent as DatePickerContentPrimitive,
  DatePickerInput as DatePickerInputPrimitive,
  DatePickerPreset as DatePickerPresetPrimitive,
  DatePickerTrigger as DatePickerTriggerPrimitive
} from "@ui-sdk/react/date-picker"
import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon, XIcon } from "./icons.tsx"

import { calendarGridClass, dayClass, navButton, weekdayClass } from "./calendar.tsx"
import { useHaptics } from "./haptics.tsx"
import { type ClassNameProp, cn } from "./lib/cn.ts"
import { FieldAnchorProvider, useFieldAnchor } from "./lib/field-anchor.tsx"
import { floatingSurface, POPUP_OFFSET } from "./lib/overlays-styles.ts"
import { fieldFocusWithin, fieldHover } from "./lib/select-styles.ts"

type RootProps = ComponentProps<typeof DatePickerRoot>
// Whether the picker selects a range, for the calendar grid's range styling.
const RangeContext = createContext(false)

export type DatePickerProps = ClassNameProp<Omit<RootProps, "children">> & {
  readonly children?: ReactNode
}

/** The field shell: inputs, then the clear and calendar buttons. The calendar anchors to the whole shell. */
export function DatePicker(props: DatePickerProps) {
  return (
    <FieldAnchorProvider>
      <DatePickerField {...props} />
    </FieldAnchorProvider>
  )
}

function DatePickerField({ className, onValueChange, children, ...props }: DatePickerProps) {
  const haptic = useHaptics()
  const anchor = useFieldAnchor()
  const change = useCallback<NonNullable<RootProps["onValueChange"]>>(
    (value, details) => {
      haptic("selection")
      onValueChange?.(value, details)
    },
    [haptic, onValueChange]
  )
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

export function DatePickerSeparator() {
  return (
    <span aria-hidden="true" className="px-1 text-fg-subtle">
      –
    </span>
  )
}

const iconButton =
  "grid size-6 pointer-coarse:size-9 shrink-0 place-items-center rounded-sm text-icon-strong outline-none transition-[background-color,color,scale,opacity] duration-150 hover:bg-hover hover:text-ink focus-ring"

export function DatePickerTrigger({
  className,
  ...props
}: ClassNameProp<Omit<ComponentProps<typeof DatePickerTriggerPrimitive>, "children">>) {
  return (
    <DatePickerTriggerPrimitive
      aria-label="Choose date"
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

export function DatePickerClear({
  className,
  ...props
}: ClassNameProp<Omit<ComponentProps<typeof DatePickerClearPrimitive>, "children">>) {
  return (
    <DatePickerClearPrimitive
      aria-label="Clear date"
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

function renderWeekday(index: number) {
  return (
    <CalendarWeekday
      index={index}
      className={weekdayClass}
    />
  )
}

function renderDay(cell: { readonly date: string }) {
  return <CalendarDay value={cell.date} className={dayClass} />
}

export type DatePickerContentProps =
  & ClassNameProp<
    Omit<ComponentProps<typeof DatePickerContentPrimitive>, "children">
  >
  & {
    /** Presets shown in a column beside the calendar. */
    readonly presets?: ReactNode
  }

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
        <CalendarPrevious className={navButton}>
          <ChevronLeftIcon aria-hidden="true" className="size-4" />
        </CalendarPrevious>
        <CalendarHeading className="m-0 text-center text-[15px] font-semibold tracking-[-0.01em]" />
        <CalendarNext className={navButton}>
          <ChevronRightIcon aria-hidden="true" className="size-4" />
        </CalendarNext>
        <CalendarGrid className={calendarGridClass(range)}>
          <CalendarWeekdays>{renderWeekday}</CalendarWeekdays>
          <CalendarWeeks>{renderDay}</CalendarWeeks>
        </CalendarGrid>
      </div>
    </DatePickerContentPrimitive>
  )
}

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
