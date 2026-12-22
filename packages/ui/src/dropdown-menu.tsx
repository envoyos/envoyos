import { type ComponentProps, createContext, type ReactNode, use, useCallback } from "react"

import {
  Menu,
  MenuCheckboxItem as MenuCheckboxItemPrimitive,
  MenuContent as MenuContentPrimitive,
  MenuGroup,
  MenuGroupLabel as MenuGroupLabelPrimitive,
  MenuItem as MenuItemPrimitive,
  MenuItemIcon,
  MenuItemIndicator,
  MenuRadioGroup,
  MenuRadioItem as MenuRadioItemPrimitive,
  MenuSeparator as MenuSeparatorPrimitive,
  MenuSub,
  MenuSubContent as MenuSubContentPrimitive,
  MenuSubTrigger as MenuSubTriggerPrimitive,
  MenuTrigger as MenuTriggerPrimitive
} from "@ui-sdk/react/menu"
import type { VariantProps } from "class-variance-authority"
import { CheckIcon } from "./icons.tsx"

import { buttonVariants } from "./button.tsx"
import { useHaptics } from "./haptics.tsx"
import { cn } from "./lib/cn.ts"
import { menuItem, menuLabel, menuSeparator, menuSurface, sheetPresentation } from "./lib/overlays-styles.ts"

/**
 * `theme` follows the page (white in light, raised grey in dark). `dark` keeps the menu dark in both
 * themes by re-valuing the tokens inside it. `light` is the old name for `theme`.
 */
export type MenuTone = "theme" | "dark" | "light"

const ToneContext = createContext<MenuTone>("theme")

export { MenuGroup as DropdownMenuGroup, MenuRadioGroup as DropdownMenuRadioGroup, MenuSub as DropdownMenuSub }

export type DropdownMenuProps = ComponentProps<typeof Menu>

/** Becomes a bottom sheet on small touch screens unless `presentation` says otherwise. */
export function DropdownMenu({ presentation = "auto", ...props }: DropdownMenuProps) {
  return <Menu presentation={presentation} {...props} />
}

type ButtonLook = VariantProps<typeof buttonVariants>

export type DropdownMenuTriggerProps =
  & Omit<
    ComponentProps<typeof MenuTriggerPrimitive>,
    "className"
  >
  & ButtonLook
  & { readonly className?: string; readonly bare?: boolean }

// While its menu is open a trigger holds its hover colour, per look, so a filled trigger never washes out.
const OPEN_LOOK: Partial<Record<NonNullable<ButtonLook["variant"]>, string>> = {
  primary: "data-open:bg-accent-solid-hover",
  secondary: "data-open:bg-bg-3-hover",
  soft: "data-open:bg-field-2",
  outline: "data-open:bg-bg-2 dark:data-open:bg-field-2",
  ghost: "data-open:bg-pressed",
  // The accent look's own hover fill: its accent-700 text stays readable on it, unlike the solid fill.
  accent: "data-open:bg-accent-200"
}

export function DropdownMenuTrigger({
  className,
  variant = "secondary",
  size,
  shape,
  block,
  bare = false,
  ...props
}: DropdownMenuTriggerProps) {
  return (
    <MenuTriggerPrimitive
      {...props}
      className={cn(
        bare
          ? "outline-none focus-ring"
          : !props.render &&
            [buttonVariants({ variant, size, shape, block }), variant ? OPEN_LOOK[variant] : undefined],
        className
      )}
    />
  )
}

// Items without an icon line up with the labels of items that have one (16px icon + 8px gap).
const contentBase = cn(
  menuSurface,
  sheetPresentation,
  "group/menu min-w-[200px] max-w-[min(20rem,calc(100vw-24px))] max-h-(--available-height) overflow-y-auto overscroll-contain",
  "[&[data-has-icons]_[role^=menuitem]:not([data-has-icon])]:ps-8 [&[data-has-icons]_[data-slot=menu-group-label]]:ps-8",
  "data-[presentation=sheet]:rounded-t-3xl data-[presentation=sheet]:px-2 data-[presentation=sheet]:pt-3 [--sheet-backdrop:var(--color-scrim)]"
)

function toneClass(tone: MenuTone) {
  return tone === "dark" ? "dark" : undefined
}

export type DropdownMenuContentProps =
  & Omit<
    ComponentProps<typeof MenuContentPrimitive>,
    "className" | "children"
  >
  & {
    readonly className?: string
    readonly children?: ReactNode
    readonly tone?: MenuTone
  }

export function DropdownMenuContent({
  className,
  children,
  tone = "theme",
  sideOffset = 4,
  collisionPadding = 8,
  ...props
}: DropdownMenuContentProps) {
  return (
    <ToneContext value={tone}>
      <MenuContentPrimitive
        {...props}
        sideOffset={sideOffset}
        collisionPadding={collisionPadding}
        className={cn(contentBase, toneClass(tone), className)}
      >
        {children}
      </MenuContentPrimitive>
    </ToneContext>
  )
}

export function DropdownMenuSubContent({
  className,
  children,
  sideOffset = 5,
  ...props
}: Omit<ComponentProps<typeof MenuSubContentPrimitive>, "className" | "children"> & {
  readonly className?: string
  readonly children?: ReactNode
}) {
  const tone = use(ToneContext)
  return (
    <MenuSubContentPrimitive
      {...props}
      sideOffset={sideOffset}
      className={cn(contentBase, toneClass(tone), className)}
    >
      {children}
    </MenuSubContentPrimitive>
  )
}

const itemBase = cn(
  menuItem,
  "group/item pointer-coarse:min-h-11 group-data-[presentation=sheet]/menu:text-[15px]",
  // Destructive rows stay red, icon included, in every state; the darker light red keeps 4.5:1 on the tint.
  "data-destructive:text-danger-fg dark:data-destructive:text-danger data-destructive:data-highlighted:bg-danger-tint data-destructive:active:bg-danger-tint",
  "[&_[data-slot=menu-item-icon]]:text-icon not-data-destructive:data-highlighted:[&_[data-slot=menu-item-icon]]:text-fg data-destructive:[&_[data-slot=menu-item-icon]]:text-current",
  // The primitive renders the shortcut itself, so it is styled from the item; see `shortcutText`.
  "[&_[data-slot=menu-shortcut]]:ms-auto [&_[data-slot=menu-shortcut]]:ps-5 [&_[data-slot=menu-shortcut]]:text-[13px] [&_[data-slot=menu-shortcut]]:font-normal [&_[data-slot=menu-shortcut]]:tracking-[0.02em] [&_[data-slot=menu-shortcut]]:text-fg-subtle [&_[data-slot=menu-shortcut]]:tabular"
)

export type DropdownMenuItemProps =
  & Omit<
    ComponentProps<typeof MenuItemPrimitive>,
    "className" | "children"
  >
  & {
    readonly className?: string
    readonly children?: ReactNode
    readonly icon?: ReactNode
  }

export function DropdownMenuItem({
  className,
  icon,
  children,
  onSelect,
  destructive,
  ...props
}: DropdownMenuItemProps) {
  const haptic = useHaptics()
  const select = useCallback(
    (event: Event) => {
      haptic(destructive ? "nudge" : "selection")
      return onSelect?.(event)
    },
    [destructive, haptic, onSelect]
  )
  return (
    <MenuItemPrimitive
      {...props}
      {...(destructive === undefined ? {} : { destructive })}
      onSelect={select}
      className={cn(itemBase, className)}
    >
      {icon ? <MenuItemIcon>{icon}</MenuItemIcon> : null}
      {children}
    </MenuItemPrimitive>
  )
}

const radioMark =
  "grid size-4 shrink-0 place-items-center text-fg transition-[opacity,scale] duration-200 ease-swift data-unchecked:scale-75 data-unchecked:opacity-0 motion-reduce:transition-none [&_svg]:size-4"

type CheckableProps<T> = Omit<T, "className" | "children"> & {
  readonly className?: string
  readonly children?: ReactNode
  readonly icon?: ReactNode
}

function CheckboxMark({ elevated = false }: { elevated?: boolean }) {
  return (
    <span
      className={cn(
        "grid size-4 shrink-0 place-items-center rounded-[5px] transition-[background-color,box-shadow] duration-150 group-data-checked/item:bg-accent-solid group-data-checked/item:shadow-none",
        elevated
          ? "size-3.5 rounded-[3px] shadow-[inset_0_0_0_1px_var(--color-icon)] group-data-highlighted/item:shadow-[inset_0_0_0_1px_var(--color-accent-solid-hover)] group-data-checked/item:shadow-none!"
          : "shadow-[inset_0_0_0_1.5px_var(--color-icon)]"
      )}
    >
      <MenuItemIndicator
        keepMounted
        className="grid place-items-center text-white transition-[opacity,scale] duration-200 ease-swift data-unchecked:scale-50 data-unchecked:opacity-0 motion-reduce:transition-none"
      >
        <CheckIcon aria-hidden="true" className="size-[11px]!" strokeWidth={2.5} />
      </MenuItemIndicator>
    </span>
  )
}

export function DropdownMenuCheckboxItem({
  indicator = "end",
  className,
  children,
  icon,
  ...props
}: CheckableProps<ComponentProps<typeof MenuCheckboxItemPrimitive>> & { indicator?: "start" | "end" }) {
  return (
    <MenuCheckboxItemPrimitive {...props} className={cn(itemBase, indicator === "start" && "ps-2!", className)}>
      {indicator === "start" && <CheckboxMark elevated />}
      {icon ? <MenuItemIcon>{icon}</MenuItemIcon> : null}
      {children}
      {indicator === "end" && (
        <span className="ms-auto ps-5">
          <CheckboxMark />
        </span>
      )}
    </MenuCheckboxItemPrimitive>
  )
}

export function DropdownMenuRadioItem({
  className,
  children,
  icon,
  ...props
}: CheckableProps<ComponentProps<typeof MenuRadioItemPrimitive>>) {
  const mark = (
    <MenuItemIndicator keepMounted className={radioMark}>
      <CheckIcon aria-hidden="true" strokeWidth={2.25} />
    </MenuItemIndicator>
  )
  return (
    <MenuRadioItemPrimitive {...props} className={cn(itemBase, className)}>
      {icon ? <MenuItemIcon>{icon}</MenuItemIcon> : null}
      {children}
      <span className="ms-auto ps-5">{mark}</span>
    </MenuRadioItemPrimitive>
  )
}

export function DropdownMenuSubTrigger({
  className,
  children,
  icon,
  ...props
}: Omit<ComponentProps<typeof MenuSubTriggerPrimitive>, "className" | "children"> & {
  readonly className?: string
  readonly children?: ReactNode
  readonly icon?: ReactNode
}) {
  return (
    <MenuSubTriggerPrimitive {...props} className={cn(itemBase, "data-open:bg-hover", className)}>
      {icon ? <MenuItemIcon>{icon}</MenuItemIcon> : null}
      {children}
      <svg
        aria-hidden="true"
        className="ms-auto -me-1 size-3! text-fg-faint group-data-open/item:text-ink group-data-highlighted/item:text-ink rtl:-scale-x-100"
        viewBox="0 0 12 12"
        fill="currentColor"
      >
        <path d="M4 3.9q0-.95.8-.5l3.6 2.1q.8.5 0 1L4.8 8.6q-.8.45-.8-.5Z" />
      </svg>
    </MenuSubTriggerPrimitive>
  )
}

function focusMenuSearch(input: HTMLInputElement | null) {
  if (!input) return
  const frame = requestAnimationFrame(() => {
    const menu = input.closest("[role=\"menu\"]")
    if (menu?.isConnected && !matchMedia("(pointer: coarse)").matches) {
      input.focus({ preventScroll: true })
    }
  })
  return () => cancelAnimationFrame(frame)
}

/** Search a menu without sending text input to the menu typeahead. */
export function DropdownMenuSearch({ value, onChange, placeholder, shortcut }: {
  value: string
  onChange: (value: string) => void
  placeholder: string
  shortcut?: string
}) {
  return (
    <label className="sticky -top-1.5 z-10 -mx-1.5 -mt-1.5 mb-1.5 flex h-9 items-center gap-2 border-b-[0.5px] border-hairline bg-popover px-3.5 text-[13px] font-[450] tracking-normal">
      <input
        ref={focusMenuSearch}
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        className="min-w-0 flex-1 outline-none placeholder:text-fg-muted"
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape" || event.key === "Tab") return
          event.stopPropagation()
          if (["ArrowDown", "ArrowUp", "Enter"].includes(event.key)) {
            event.preventDefault()
            const items = event.currentTarget.closest("[role=\"menu\"]")?.querySelectorAll<HTMLElement>(
              "[role^=\"menuitem\"]:not([aria-disabled=true])"
            )
            const item = items?.[event.key === "ArrowUp" ? items.length - 1 : 0]
            if (event.key === "Enter") item?.click()
            else item?.focus()
          }
        }}
      />
      {shortcut && <kbd className="rounded border border-hairline px-1 text-xs text-fg-muted">{shortcut}</kbd>}
    </label>
  )
}

export function DropdownMenuLabel({
  className,
  ...props
}: Omit<ComponentProps<typeof MenuGroupLabelPrimitive>, "className"> & {
  readonly className?: string
}) {
  return <MenuGroupLabelPrimitive {...props} className={cn(menuLabel, className)} />
}

export function DropdownMenuSeparator({
  className,
  ...props
}: Omit<ComponentProps<typeof MenuSeparatorPrimitive>, "className"> & {
  readonly className?: string
}) {
  return <MenuSeparatorPrimitive {...props} className={cn(menuSeparator, className)} />
}
