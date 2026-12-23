/**
 * Dropdown menu and its parts. Wraps the UI SDK menu with the kit's surfaces, haptics and checkable items.
 * @stability unstable
 * @since 0.0.1
 */
import {
  Menu,
  MenuContent as MenuContentPrimitive,
  MenuGroup,
  MenuGroupLabel as MenuGroupLabelPrimitive,
  MenuRadioGroup,
  MenuSeparator as MenuSeparatorPrimitive,
  MenuSub,
  MenuSubContent as MenuSubContentPrimitive,
  MenuTrigger as MenuTriggerPrimitive
} from "@ui-sdk/react/menu"
import type { VariantProps } from "class-variance-authority"
import { type ComponentProps, createContext, type ReactNode, use } from "react"

import { buttonVariants } from "./button.tsx"
import { type ClassNameProp, cn } from "./lib/cn.ts"
import { menuLabel, menuSeparator, menuSurface, POPUP_OFFSET, sheetPresentation } from "./lib/overlays-styles.ts"

export {
  DropdownMenuCheckboxItem,
  DropdownMenuItem,
  type DropdownMenuItemProps,
  DropdownMenuRadioItem,
  DropdownMenuSubTrigger
} from "./dropdown-menu-items.tsx"

/**
 * `theme` follows the page (white in light, raised grey in dark). `dark` keeps the menu dark in both
 * themes by re-valuing the tokens inside it.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type MenuTone = "theme" | "dark"

const ToneContext = createContext<MenuTone>("theme")

export { MenuGroup as DropdownMenuGroup, MenuRadioGroup as DropdownMenuRadioGroup, MenuSub as DropdownMenuSub }

/**
 * Props for `DropdownMenu`. `presentation` defaults to `auto`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type DropdownMenuProps = ComponentProps<typeof Menu>

/**
 * Becomes a bottom sheet on small touch screens unless `presentation` says otherwise.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DropdownMenu({ presentation = "auto", ...props }: DropdownMenuProps) {
  return <Menu presentation={presentation} {...props} />
}

type ButtonLook = VariantProps<typeof buttonVariants>

/**
 * Props for `DropdownMenuTrigger`. Button look props apply only when `render` is not set. `bare` drops the button
 * look and keeps only a focus ring.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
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

/**
 * Opens the menu. It looks like a button and holds its hover color while the menu is open.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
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

/**
 * Props for `DropdownMenuContent`. `tone` defaults to `theme`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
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

/**
 * The menu popup. It offsets from its trigger, keeps 8px from the viewport edge, scrolls when taller than the
 * space available, and passes `tone` to submenus.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DropdownMenuContent({
  className,
  children,
  tone = "theme",
  sideOffset = POPUP_OFFSET,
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

/**
 * Popup for a submenu. It uses the tone of the parent `DropdownMenuContent`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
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

/**
 * Search a menu without sending text input to the menu typeahead.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DropdownMenuSearch({ value, onChange, placeholder, shortcut }: {
  readonly value: string
  readonly onChange: (value: string) => void
  readonly placeholder: string
  readonly shortcut?: string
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
          // The Enter that commits an IME composition is not a choice.
          if (event.nativeEvent.isComposing) return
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

/**
 * Heading for a group of menu items.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DropdownMenuLabel({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof MenuGroupLabelPrimitive>>) {
  return <MenuGroupLabelPrimitive {...props} className={cn(menuLabel, className)} />
}

/**
 * A divider between groups of menu items.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DropdownMenuSeparator({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof MenuSeparatorPrimitive>>) {
  return <MenuSeparatorPrimitive {...props} className={cn(menuSeparator, className)} />
}
