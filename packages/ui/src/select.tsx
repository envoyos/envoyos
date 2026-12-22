import { type ComponentProps, type ReactNode, useCallback } from "react"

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
import { CheckIcon, ChevronDownIcon, SearchIcon } from "./icons.tsx"

import { useHaptics } from "./haptics.tsx"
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

export const Select = SelectRoot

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

export type SelectTriggerProps =
  & ClassNameProp<
    Omit<ComponentProps<typeof SelectTriggerPrimitive>, "children">
  >
  & VariantProps<typeof fieldTrigger>
  & {
    readonly placeholder?: string
    readonly children?: ReactNode
  }

/** A field-styled button that shows the value and a chevron that turns as the list opens. */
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

export const SelectValue = SelectValuePrimitive

export type SelectContentProps =
  & ClassNameProp<
    Omit<ComponentProps<typeof SelectContentPrimitive>, "children">
  >
  & {
    readonly children?: ReactNode
  }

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

export type SelectItemProps =
  & ClassNameProp<
    Omit<ComponentProps<typeof SelectItemPrimitive>, "children">
  >
  & {
    readonly children?: ReactNode
    readonly icon?: ReactNode
  }

export function SelectItem({ className, children, icon, onClick, ...props }: SelectItemProps) {
  const haptic = useHaptics()
  const press = useCallback(
    (event: Parameters<NonNullable<SelectItemProps["onClick"]>>[0]) => {
      haptic("selection")
      onClick?.(event)
    },
    [haptic, onClick]
  )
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

export function SelectGroup({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof SelectGroupPrimitive>>) {
  return <SelectGroupPrimitive {...props} className={cn("py-0.5", className)} />
}

export function SelectGroupLabel({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof SelectGroupLabelPrimitive>>) {
  return <SelectGroupLabelPrimitive {...props} className={cn(listGroupLabel, className)} />
}

export function SelectSeparator({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof SelectSeparatorPrimitive>>) {
  return <SelectSeparatorPrimitive {...props} className={cn(listSeparator, className)} />
}

export function SelectSearch({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof SelectInputPrimitive>>) {
  return (
    <div className="sticky -top-1.5 z-10 -mx-1.5 -mt-1.5 mb-1 bg-popover px-1.5 pt-1.5 pb-1">
      <div className="flex h-10 items-center gap-2 rounded-sm bg-field px-3 focus-within:shadow-[inset_0_0_0_1px_var(--color-border-strong)]">
        <SearchIcon aria-hidden="true" className="size-4 shrink-0 text-icon" />
        <SelectInputPrimitive
          aria-label="Search"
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

export function SelectEmpty({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof SelectEmptyPrimitive>>) {
  return <SelectEmptyPrimitive {...props} className={cn(listEmpty, className)} />
}
