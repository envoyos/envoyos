/**
 * Autocomplete field and suggestion list. Wraps the UI SDK autocomplete in the kit's field and list styling.
 * @stability unstable
 * @since 0.0.1
 */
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
import type { ComponentProps, ReactNode } from "react"

import { useHapticHandler } from "./haptics.tsx"
import { SearchIcon, XIcon } from "./icons.tsx"
import { useUiLabels } from "./labels.tsx"
import { type ClassNameProp, cn } from "./lib/cn.ts"
import { FieldAnchorProvider, useFieldAnchor } from "./lib/field-anchor.tsx"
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

/**
 * The suggestions anchor to the whole field shell, not the inner input, so they match its width.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export const Autocomplete = ((props: ComponentProps<typeof AutocompleteRoot>) => (
  <FieldAnchorProvider>
    <AutocompleteRoot {...props} />
  </FieldAnchorProvider>
)) as typeof AutocompleteRoot

/**
 * Scrollable list that holds the items. Re-exported from the UI SDK without extra styling.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export const AutocompleteList = AutocompleteListPrimitive

/**
 * Visible label for the input.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AutocompleteLabel({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof AutocompleteLabelPrimitive>>) {
  return (
    <AutocompleteLabelPrimitive
      {...props}
      className={cn("mb-1.5 block text-sm font-medium text-fg-muted", className)}
    />
  )
}

/**
 * Props for `AutocompleteInput`. `search` and `clearable` both default to `true`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type AutocompleteInputProps = ClassNameProp<ComponentProps<typeof AutocompleteInputPrimitive>> & {
  /** A leading search glass. */
  readonly search?: boolean
  /** A clear button that appears once there is text. */
  readonly clearable?: boolean
  /** Styles the text input inside the field; `className` styles the field itself. */
  readonly inputClassName?: string
}

/**
 * Text field shell with an optional leading search icon and a clear button. The clear button is labeled "Clear",
 * or the `clear` label, and shows only when there is text. The popup anchors to this shell.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AutocompleteInput({
  className,
  inputClassName,
  search = true,
  clearable = true,
  ...props
}: AutocompleteInputProps) {
  const anchor = useFieldAnchor()
  const labels = useUiLabels()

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
            aria-label={labels.clear ?? "Clear"}
            className="-me-2 grid size-6 pointer-coarse:size-9 shrink-0 animate-pop-in place-items-center rounded-sm text-icon transition-[background-color,color,scale] duration-150 hover:bg-hover hover:text-ink focus-ring motion-reduce:animate-none"
          >
            <XIcon aria-hidden="true" className="size-4" />
          </AutocompleteClearPrimitive>
        ) :
        null}
    </div>
  )
}

/**
 * Popup that holds the suggestions. It anchors to the field shell when one exists, so it matches the field width.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AutocompleteContent({
  className,
  children,
  sideOffset = POPUP_OFFSET,
  ...props
}: ClassNameProp<Omit<ComponentProps<typeof AutocompleteContentPrimitive>, "children">> & {
  readonly children?: ReactNode
}) {
  const anchor = useFieldAnchor()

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

/**
 * Props for `AutocompleteItem`. `icon` leads the row and `hint` trails it.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type AutocompleteItemProps =
  & ClassNameProp<
    Omit<ComponentProps<typeof AutocompleteItemPrimitive>, "children">
  >
  & {
    readonly children?: ReactNode
    readonly icon?: ReactNode
    /** Trailing detail, like a record type or an owner. */
    readonly hint?: ReactNode
  }

/**
 * One suggestion row. Matched text from the filter is shown in bold, long text truncates, and a press plays the
 * selection haptic.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AutocompleteItem({
  className,
  children,
  icon,
  hint,
  onClick,
  ...props
}: AutocompleteItemProps) {
  const press = useHapticHandler("selection", onClick)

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

/**
 * Groups related suggestions under one label.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AutocompleteGroup({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof AutocompleteGroupPrimitive>>) {
  return <AutocompleteGroupPrimitive {...props} className={cn("py-0.5", className)} />
}

/**
 * Heading for an `AutocompleteGroup`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AutocompleteGroupLabel({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof AutocompleteGroupLabelPrimitive>>) {
  return <AutocompleteGroupLabelPrimitive {...props} className={cn(listGroupLabel, className)} />
}

/**
 * Message shown when no suggestion matches.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AutocompleteEmpty({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof AutocompleteEmptyPrimitive>>) {
  return <AutocompleteEmptyPrimitive {...props} className={cn(listEmpty, className)} />
}
