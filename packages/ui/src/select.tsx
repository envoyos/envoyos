/**
 * A dropdown for choosing a value from a list, with optional search, groups and item icons.
 * @stability unstable
 * @since 0.0.1
 */
import {
  Select as SelectRoot,
  SelectContent as SelectContentPrimitive,
  SelectEmpty as SelectEmptyPrimitive,
  SelectGroup as SelectGroupPrimitive,
  SelectGroupLabel as SelectGroupLabelPrimitive,
  SelectInput as SelectInputPrimitive,
  SelectItem as SelectItemPrimitive,
  SelectItemIndicator,
  SelectLabel as SelectLabelPrimitive,
  SelectSeparator as SelectSeparatorPrimitive,
  SelectTrigger as SelectTriggerPrimitive,
  SelectValue as SelectValuePrimitive
} from "@ui-sdk/react/select"
import type { VariantProps } from "class-variance-authority"
import type { ComponentProps, ReactNode } from "react"

import { useHapticHandler } from "./haptics.tsx"
import { CheckIcon, ChevronDownIcon, SearchIcon } from "./icons.tsx"
import { useUiLabels } from "./labels.tsx"
import { type ClassNameProp, cn } from "./lib/cn.ts"
import { POPUP_OFFSET } from "./lib/overlays-styles.ts"
import {
  fieldTrigger,
  listCheck,
  listEmpty,
  listGroupLabel,
  listItem,
  listItemIcon,
  listPopup,
  listSeparator
} from "./lib/select-styles.ts"

/**
 * Root that holds the value and open state of a select.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export const Select = SelectRoot

/**
 * The select's visible label.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SelectLabel({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof SelectLabelPrimitive>>) {
  return (
    <SelectLabelPrimitive
      {...props}
      className={cn("mb-1.5 block text-sm font-medium text-fg-muted", className)}
    />
  )
}

/**
 * Props for `SelectTrigger`. `size` picks the field height.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type SelectTriggerProps =
  & ClassNameProp<
    Omit<ComponentProps<typeof SelectTriggerPrimitive>, "children">
  >
  & VariantProps<typeof fieldTrigger>
  & {
    readonly placeholder?: string
    readonly children?: ReactNode
  }

/**
 * A field-styled button that shows the value and a chevron that turns as the list opens.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SelectTrigger({
  className,
  size,
  placeholder,
  children,
  ...props
}: SelectTriggerProps) {
  return (
    <SelectTriggerPrimitive {...props} className={cn(fieldTrigger({ size }), className)}>
      {children ?? (
        <SelectValuePrimitive
          {...(placeholder === undefined ? {} : { placeholder })}
          className="min-w-0 flex-1 truncate data-placeholder:text-fg-subtle"
        />
      )}
      <ChevronDownIcon
        aria-hidden="true"
        className="ms-auto size-4 shrink-0 text-icon transition-transform duration-300 ease-snappy group-data-open/trigger:rotate-180"
      />
    </SelectTriggerPrimitive>
  )
}

/**
 * The text of the chosen value inside a custom `SelectTrigger`. It shows a placeholder when nothing is chosen.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export const SelectValue = SelectValuePrimitive

/**
 * Props for `SelectContent`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type SelectContentProps =
  & ClassNameProp<
    Omit<ComponentProps<typeof SelectContentPrimitive>, "children">
  >
  & {
    readonly children?: ReactNode
  }

/**
 * The popup list that holds the items. It is offset from the trigger by the kit's standard popup gap.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SelectContent({
  className,
  children,
  sideOffset = POPUP_OFFSET,
  ...props
}: SelectContentProps) {
  return (
    <SelectContentPrimitive {...props} sideOffset={sideOffset} className={cn(listPopup, className)}>
      {children}
    </SelectContentPrimitive>
  )
}

/**
 * Props for `SelectItem`. `icon` shows before the text.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type SelectItemProps =
  & ClassNameProp<
    Omit<ComponentProps<typeof SelectItemPrimitive>, "children">
  >
  & {
    readonly children?: ReactNode
    readonly icon?: ReactNode
  }

/**
 * One choice. It plays a selection haptic when pressed and shows a check while chosen.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SelectItem({ className, children, icon, onClick, ...props }: SelectItemProps) {
  const press = useHapticHandler("selection", onClick)

  return (
    <SelectItemPrimitive {...props} onClick={press} className={cn(listItem, className)}>
      {icon ?
        <span className={listItemIcon}>{icon}</span> :
        null}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      <SelectItemIndicator keepMounted className={listCheck}>
        <CheckIcon aria-hidden="true" className="size-4" strokeWidth={2.25} />
      </SelectItemIndicator>
    </SelectItemPrimitive>
  )
}

/**
 * Groups related items under a `SelectGroupLabel`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SelectGroup({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof SelectGroupPrimitive>>) {
  return <SelectGroupPrimitive {...props} className={cn("py-0.5", className)} />
}

/**
 * The heading of a `SelectGroup`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SelectGroupLabel({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof SelectGroupLabelPrimitive>>) {
  return <SelectGroupLabelPrimitive {...props} className={cn(listGroupLabel, className)} />
}

/**
 * A line between items or groups.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SelectSeparator({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof SelectSeparatorPrimitive>>) {
  return <SelectSeparatorPrimitive {...props} className={cn(listSeparator, className)} />
}

/**
 * A search input pinned to the top of the list that filters the items as you type. Its label defaults to "Search".
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SelectSearch({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof SelectInputPrimitive>>) {
  const labels = useUiLabels()

  return (
    <div className="sticky -top-1.5 z-10 -mx-1.5 -mt-1.5 mb-1 bg-popover px-1.5 pt-1.5 pb-1">
      <div className="flex h-10 items-center gap-2 rounded-sm bg-field-2 px-3 focus-within:shadow-[inset_0_0_0_1px_var(--color-focus)]">
        <SearchIcon aria-hidden="true" className="size-4 shrink-0 text-icon" />
        <SelectInputPrimitive
          aria-label={labels.search ?? "Search"}
          {...props}
          className={cn(
            "min-w-0 flex-1 bg-transparent text-[15px] text-fg outline-none placeholder:text-fg-subtle",
            className
          )}
        />
      </div>
    </div>
  )
}

/**
 * The message shown when the search matches no item.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SelectEmpty({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof SelectEmptyPrimitive>>) {
  return <SelectEmptyPrimitive {...props} className={cn(listEmpty, className)} />
}
