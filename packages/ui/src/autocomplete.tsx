import { type ComponentProps, createContext, type ReactNode, use, useCallback, useMemo, useState } from "react"

import {
  Autocomplete as AutocompleteRoot,
  AutocompleteClear as AutocompleteClearPrimitive,
  AutocompleteContent as AutocompleteContentPrimitive,
  AutocompleteEmpty as AutocompleteEmptyPrimitive,
  AutocompleteGroup as AutocompleteGroupPrimitive,
  AutocompleteGroupLabel as AutocompleteGroupLabelPrimitive,
  AutocompleteInput as AutocompleteInputPrimitive,
  AutocompleteItem as AutocompleteItemPrimitive,
  AutocompleteItemText,
  AutocompleteLabel as AutocompleteLabelPrimitive,
  AutocompleteList as AutocompleteListPrimitive
} from "@ui-sdk/react/autocomplete"
import { SearchIcon, XIcon } from "./icons.tsx"

import { useHaptics } from "./haptics.tsx"
import { cn } from "./lib/cn.ts"
import { POPUP_OFFSET } from "./lib/overlays-styles.ts"
import {
  fieldFocusWithin,
  fieldHover,
  listEmpty,
  listGroupLabel,
  listItem,
  listItemIcon,
  listPopup
} from "./lib/select-styles.ts"

type Classed<T> = Omit<T, "className"> & { readonly className?: string }

interface FieldAnchor {
  readonly field: HTMLDivElement | null
  readonly setField: (element: HTMLDivElement | null) => void
}

const FieldAnchorContext = createContext<FieldAnchor | null>(null)

/** The suggestions anchor to the whole field shell, not the inner input, so they match its width. */
export const Autocomplete = ((props: ComponentProps<typeof AutocompleteRoot>) => {
  const [field, setField] = useState<HTMLDivElement | null>(null)
  const anchor = useMemo(() => ({ field, setField }), [field])
  return (
    <FieldAnchorContext value={anchor}>
      <AutocompleteRoot {...props} />
    </FieldAnchorContext>
  )
}) as typeof AutocompleteRoot
export const AutocompleteList = AutocompleteListPrimitive

export function AutocompleteLabel({
  className,
  ...props
}: Classed<ComponentProps<typeof AutocompleteLabelPrimitive>>) {
  return (
    <AutocompleteLabelPrimitive
      {...props}
      className={cn("mb-1.5 block text-sm font-medium text-fg-muted", className)}
    />
  )
}

export type AutocompleteInputProps = Classed<ComponentProps<typeof AutocompleteInputPrimitive>> & {
  /** A leading search glass. */
  readonly search?: boolean
  /** A clear button that appears once there is text. */
  readonly clearable?: boolean
  /** Styles the text input inside the field; `className` styles the field itself. */
  readonly inputClassName?: string
}

export function AutocompleteInput({
  className,
  inputClassName,
  search = true,
  clearable = true,
  ...props
}: AutocompleteInputProps) {
  const anchor = use(FieldAnchorContext)
  return (
    <div
      ref={anchor?.setField}
      className={cn(
        "flex h-8 pointer-coarse:h-11 w-full min-w-0 items-center gap-2 rounded-md bg-panel shadow-hairline px-3 text-fg transition-[background-color,box-shadow] duration-150",
        fieldHover,
        fieldFocusWithin,
        className
      )}
    >
      {search ? <SearchIcon aria-hidden="true" className="size-4 shrink-0 text-icon" /> : null}
      <AutocompleteInputPrimitive
        {...props}
        className={cn(
          "min-w-0 flex-1 bg-transparent text-[13px] pointer-coarse:text-base text-fg outline-none placeholder:text-fg-subtle",
          inputClassName
        )}
      />
      {clearable ?
        (
          <AutocompleteClearPrimitive
            aria-label="Clear"
            className="-me-2 grid size-6 pointer-coarse:size-9 shrink-0 animate-pop-in place-items-center rounded-sm text-icon transition-[background-color,color,scale] duration-150 hover:bg-hover hover:text-ink focus-ring motion-reduce:animate-none"
          >
            <XIcon aria-hidden="true" className="size-4" />
          </AutocompleteClearPrimitive>
        ) :
        null}
    </div>
  )
}

export function AutocompleteContent({
  className,
  children,
  sideOffset = POPUP_OFFSET,
  ...props
}: Classed<Omit<ComponentProps<typeof AutocompleteContentPrimitive>, "children">> & {
  readonly children?: ReactNode
}) {
  const anchor = use(FieldAnchorContext)
  return (
    <AutocompleteContentPrimitive
      {...(anchor?.field ? { anchor: anchor.field } : {})}
      {...props}
      sideOffset={sideOffset}
      className={cn(listPopup, className)}
    >
      {children}
    </AutocompleteContentPrimitive>
  )
}

export type AutocompleteItemProps =
  & Classed<
    Omit<ComponentProps<typeof AutocompleteItemPrimitive>, "children">
  >
  & {
    readonly children?: ReactNode
    readonly icon?: ReactNode
    /** Trailing detail, like a record type or an owner. */
    readonly hint?: ReactNode
  }

export function AutocompleteItem({
  className,
  children,
  icon,
  hint,
  onClick,
  ...props
}: AutocompleteItemProps) {
  const haptic = useHaptics()
  const press = useCallback(
    (event: Parameters<NonNullable<AutocompleteItemProps["onClick"]>>[0]) => {
      haptic("selection")
      onClick?.(event)
    },
    [haptic, onClick]
  )
  return (
    <AutocompleteItemPrimitive
      {...props}
      onClick={press}
      className={cn(listItem, "text-fg-muted data-highlighted:text-fg", className)}
    >
      {icon ?
        <span className={listItemIcon}>{icon}</span> :
        null}
      <AutocompleteItemText className="min-w-0 flex-1 truncate [&_mark]:bg-transparent [&_mark]:font-semibold [&_mark]:text-ink">
        {children}
      </AutocompleteItemText>
      {hint ? <span className="max-w-[45%] shrink-0 truncate text-[13px] text-fg-subtle">{hint}</span> : null}
    </AutocompleteItemPrimitive>
  )
}

export function AutocompleteGroup({
  className,
  ...props
}: Classed<ComponentProps<typeof AutocompleteGroupPrimitive>>) {
  return <AutocompleteGroupPrimitive {...props} className={cn("py-0.5", className)} />
}

export function AutocompleteGroupLabel({
  className,
  ...props
}: Classed<ComponentProps<typeof AutocompleteGroupLabelPrimitive>>) {
  return <AutocompleteGroupLabelPrimitive {...props} className={cn(listGroupLabel, className)} />
}

export function AutocompleteEmpty({
  className,
  ...props
}: Classed<ComponentProps<typeof AutocompleteEmptyPrimitive>>) {
  return <AutocompleteEmptyPrimitive {...props} className={cn(listEmpty, className)} />
}
