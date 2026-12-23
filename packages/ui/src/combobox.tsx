/**
 * Combobox parts: a searchable field with a filtered popup list, single or multiple selection, and removable
 * chips.
 * @stability unstable
 * @since 0.0.1
 */
import {
  Combobox as ComboboxRoot,
  ComboboxChip as ComboboxChipPrimitive,
  ComboboxChipRemove,
  ComboboxChips as ComboboxChipsPrimitive,
  ComboboxClear as ComboboxClearPrimitive,
  ComboboxContent as ComboboxContentPrimitive,
  ComboboxEmpty as ComboboxEmptyPrimitive,
  ComboboxGroup as ComboboxGroupPrimitive,
  ComboboxGroupLabel as ComboboxGroupLabelPrimitive,
  ComboboxInput as ComboboxInputPrimitive,
  ComboboxItem as ComboboxItemPrimitive,
  ComboboxItemIndicator,
  ComboboxLabel as ComboboxLabelPrimitive,
  ComboboxList as ComboboxListPrimitive,
  ComboboxTrigger as ComboboxTriggerPrimitive,
  ComboboxValue
} from "@ui-sdk/react/combobox"
import type { ComponentProps, ReactNode } from "react"

import { useHapticHandler } from "./haptics.tsx"
import { CheckIcon, ChevronDownIcon, XIcon } from "./icons.tsx"
import { useUiLabels } from "./labels.tsx"
import { type ClassNameProp, cn } from "./lib/cn.ts"
import { FieldAnchorProvider, useFieldAnchor } from "./lib/field-anchor.tsx"
import { POPUP_OFFSET } from "./lib/overlays-styles.ts"
import {
  fieldFocusWithin,
  fieldHover,
  listCheck,
  listEmpty,
  listGroupLabel,
  listItem,
  listItemIcon,
  listPopup
} from "./lib/select-styles.ts"

/**
 * The popup anchors to the whole field, not the inner input, so it matches the field's width.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export const Combobox = ((props: ComponentProps<typeof ComboboxRoot>) => (
  <FieldAnchorProvider>
    <ComboboxRoot {...props} />
  </FieldAnchorProvider>
)) as typeof ComboboxRoot
export { ComboboxValue }

/**
 * The label above the field.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ComboboxLabel({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof ComboboxLabelPrimitive>>) {
  return (
    <ComboboxLabelPrimitive
      {...props}
      className={cn("mb-1.5 block text-sm font-medium text-fg-muted", className)}
    />
  )
}

/**
 * The field shell: wraps the input (or chips) and the trailing clear and chevron buttons.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ComboboxField({
  className,
  children,
  ...props
}: Omit<ComponentProps<"div">, "ref" | "children"> & {
  readonly children: ReactNode
}) {
  const anchor = useFieldAnchor()

  return (
    <div
      {...props}
      ref={anchor?.setField}
      className={cn(
        "group/field flex min-h-8 pointer-coarse:min-h-11 w-full min-w-0 items-center gap-1 rounded-md bg-panel shadow-hairline pe-1 text-fg transition-[background-color,box-shadow] duration-150",
        fieldHover,
        fieldFocusWithin,
        className
      )}
    >
      {children}
    </div>
  )
}

/**
 * The text input that filters the list.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ComboboxInput({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof ComboboxInputPrimitive>>) {
  return (
    <ComboboxInputPrimitive
      {...props}
      className={cn(
        "h-8 pointer-coarse:h-11 min-w-16 flex-1 bg-transparent ps-3 text-[13px] pointer-coarse:text-base text-fg outline-none placeholder:text-fg-subtle",
        className
      )}
    />
  )
}

const iconButton =
  "grid size-6 pointer-coarse:size-9 shrink-0 place-items-center rounded-sm text-icon transition-[background-color,color,scale,opacity] duration-150 hover:bg-hover hover:text-ink focus-ring"

/**
 * A chevron button that opens the list. It is named "Show options" unless `labels.showOptions` is set, and the
 * chevron flips while open.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ComboboxTrigger({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof ComboboxTriggerPrimitive>>) {
  const labels = useUiLabels()

  return (
    <ComboboxTriggerPrimitive
      aria-label={labels.showOptions ?? "Show options"}
      {...props}
      className={cn(iconButton, "group/chev", className)}
    >
      <ChevronDownIcon
        aria-hidden="true"
        className="size-4 transition-transform duration-150 ease-snappy group-data-open/chev:rotate-180"
      />
    </ComboboxTriggerPrimitive>
  )
}

/**
 * A button that clears the value. It is named "Clear" unless `labels.clear` is set.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ComboboxClear({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof ComboboxClearPrimitive>>) {
  const labels = useUiLabels()

  return (
    <ComboboxClearPrimitive
      aria-label={labels.clear ?? "Clear"}
      {...props}
      className={cn(iconButton, "animate-pop-in motion-reduce:animate-none", className)}
    >
      <XIcon aria-hidden="true" className="size-4" />
    </ComboboxClearPrimitive>
  )
}

/**
 * The row that holds the chips of a `multiple` combobox, along with the input.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ComboboxChips({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof ComboboxChipsPrimitive>>) {
  return (
    <ComboboxChipsPrimitive
      {...props}
      className={cn(
        "flex min-w-0 flex-1 flex-wrap items-center gap-1.5 py-2 ps-2 [&>input]:h-8 [&>input]:min-w-24 [&>input]:ps-2",
        className
      )}
    />
  )
}

/**
 * A removable chip for one selected value. Its remove button is named after the chip's text, which is `children`
 * when that is a string and `aria-label` otherwise.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ComboboxChip({
  className,
  children,
  ...props
}: ClassNameProp<Omit<ComponentProps<typeof ComboboxChipPrimitive>, "children">> & {
  readonly children?: ReactNode
}) {
  const labels = useUiLabels()
  // The chip's text names its remove button, so each one says what it removes.
  const text = typeof children === "string" ? children : props["aria-label"]

  return (
    <ComboboxChipPrimitive
      {...props}
      className={cn(
        "inline-flex h-8 max-w-full min-w-0 animate-pop-in items-center gap-1 rounded-sm bg-bg pe-1 ps-2.5 text-sm font-medium text-fg shadow-hairline outline-none dark:bg-field-2 motion-reduce:animate-none data-highlighted:shadow-focus focus-ring",
        className
      )}
    >
      <span className="min-w-0 truncate">{children}</span>
      <ComboboxChipRemove
        aria-label={labels.remove?.(text ?? "") ?? "Remove " + (text ?? "")}
        className="grid size-6 shrink-0 place-items-center rounded-full text-icon transition-colors hover:bg-hover hover:text-ink"
      >
        <XIcon aria-hidden="true" className="size-3.5" />
      </ComboboxChipRemove>
    </ComboboxChipPrimitive>
  )
}

interface ChipsState {
  readonly value: unknown
  readonly labels: ReadonlyArray<string>
}

// Object values all stringify to "[object Object]", so they key by their label instead.
const chipKey = (value: unknown, label: string | undefined, index: number) =>
  typeof value === "string" || typeof value === "number" ? String(value) : label ?? String(index)

function renderChips(state: ChipsState) {
  const values = Array.isArray(state.value) ? (state.value as Array<unknown>) : []

  return values.map((value, index) => (
    <ComboboxChip key={chipKey(value, state.labels[index], index)} value={value} aria-label={state.labels[index]}>
      {state.labels[index]}
    </ComboboxChip>
  ))
}

/**
 * Renders the selected values of a `multiple` combobox as removable chips.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ComboboxValueChips() {
  return <ComboboxValue>{renderChips}</ComboboxValue>
}

/**
 * The popup that holds the list. It anchors to the whole field when inside a `Combobox`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ComboboxContent({
  className,
  children,
  sideOffset = POPUP_OFFSET,
  ...props
}: ClassNameProp<Omit<ComponentProps<typeof ComboboxContentPrimitive>, "children">> & {
  readonly children?: ReactNode
}) {
  const anchor = useFieldAnchor()

  return (
    <ComboboxContentPrimitive
      {...(anchor?.field ? { anchor: anchor.field } : {})}
      {...props}
      sideOffset={sideOffset}
      className={cn(listPopup, className)}
    >
      {children}
    </ComboboxContentPrimitive>
  )
}

/**
 * The list of options inside the popup. This is the primitive list, unchanged.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export const ComboboxList = ComboboxListPrimitive

/**
 * Props for `ComboboxItem`. `icon` shows before the text.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type ComboboxItemProps =
  & ClassNameProp<
    Omit<ComponentProps<typeof ComboboxItemPrimitive>, "children">
  >
  & {
    readonly children?: ReactNode
    readonly icon?: ReactNode
  }

/**
 * One option. It shows a check when selected, truncates long text, and fires a selection haptic on press.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ComboboxItem({ className, children, icon, onClick, ...props }: ComboboxItemProps) {
  const press = useHapticHandler("selection", onClick)

  return (
    <ComboboxItemPrimitive {...props} onClick={press} className={cn(listItem, className)}>
      {icon ?
        <span className={listItemIcon}>{icon}</span> :
        null}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      <ComboboxItemIndicator keepMounted className={listCheck}>
        <CheckIcon aria-hidden="true" className="size-4" strokeWidth={2.25} />
      </ComboboxItemIndicator>
    </ComboboxItemPrimitive>
  )
}

/**
 * A group of related options.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ComboboxGroup({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof ComboboxGroupPrimitive>>) {
  return <ComboboxGroupPrimitive {...props} className={cn("py-0.5", className)} />
}

/**
 * The heading for a `ComboboxGroup`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ComboboxGroupLabel({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof ComboboxGroupLabelPrimitive>>) {
  return <ComboboxGroupLabelPrimitive {...props} className={cn(listGroupLabel, className)} />
}

/**
 * The message shown when no option matches the search.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ComboboxEmpty({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof ComboboxEmptyPrimitive>>) {
  return <ComboboxEmptyPrimitive {...props} className={cn(listEmpty, className)} />
}
