/**
 * A horizontal bar of menus, such as File and Edit. The menu parts are the dropdown menu's.
 * @stability unstable
 * @since 0.0.1
 */
import type { ComponentProps } from "react"

import { MenuTrigger } from "@ui-sdk/react/menu"
import { Menubar as MenubarPrimitive } from "@ui-sdk/react/menubar"

import { type ClassNameProp, cn } from "./lib/cn.ts"

export {
  DropdownMenu as MenubarMenu,
  DropdownMenuCheckboxItem as MenubarCheckboxItem,
  DropdownMenuContent as MenubarContent,
  DropdownMenuGroup as MenubarGroup,
  DropdownMenuItem as MenubarItem,
  DropdownMenuLabel as MenubarLabel,
  DropdownMenuRadioGroup as MenubarRadioGroup,
  DropdownMenuRadioItem as MenubarRadioItem,
  DropdownMenuSeparator as MenubarSeparator,
  DropdownMenuSub as MenubarSub,
  DropdownMenuSubContent as MenubarSubContent,
  DropdownMenuSubTrigger as MenubarSubTrigger
} from "./dropdown-menu.tsx"

/**
 * Props for `Menubar`.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export type MenubarProps = ClassNameProp<ComponentProps<typeof MenubarPrimitive>>

/**
 * The bar that holds the menus. Arrow keys move between its triggers. It lays out vertically when its orientation is vertical.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function Menubar({ className, ...props }: MenubarProps) {
  return (
    <MenubarPrimitive
      {...props}
      className={cn(
        "popup-surface flex min-h-9 w-fit max-w-full flex-wrap items-center gap-0.5 rounded-xl bg-popover p-1 shadow-menu data-[orientation=vertical]:h-auto data-[orientation=vertical]:flex-col data-[orientation=vertical]:items-stretch",
        className
      )}
    />
  )
}

/**
 * Props for `MenubarTrigger`.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export type MenubarTriggerProps = ClassNameProp<ComponentProps<typeof MenuTrigger>>

/**
 * A button in the bar that opens one menu.
 * @category components
 * @stability unstable
 * @since 0.0.1
 */
export function MenubarTrigger({ className, ...props }: MenubarTriggerProps) {
  return (
    <MenuTrigger
      {...props}
      className={cn(
        "flex h-7 pointer-coarse:h-11 items-center rounded-md px-2 text-[13px] font-medium text-fg-muted outline-none transition-[background-color,color] duration-100 select-none hover:bg-hover hover:text-fg focus-visible:bg-hover focus-visible:text-fg focus-visible:shadow-focus data-open:bg-pressed data-open:text-fg data-disabled:opacity-40",
        className
      )}
    />
  )
}
