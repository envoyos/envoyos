import type { ComponentProps } from "react"

import { Menu, MenuContextTrigger } from "@ui-sdk/react/menu"

import {
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  type DropdownMenuContentProps,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger
} from "./dropdown-menu.tsx"
import { cn } from "./lib/cn.ts"

export {
  DropdownMenuCheckboxItem as ContextMenuCheckboxItem,
  DropdownMenuGroup as ContextMenuGroup,
  DropdownMenuItem as ContextMenuItem,
  DropdownMenuLabel as ContextMenuLabel,
  DropdownMenuRadioGroup as ContextMenuRadioGroup,
  DropdownMenuRadioItem as ContextMenuRadioItem,
  DropdownMenuSeparator as ContextMenuSeparator,
  DropdownMenuSub as ContextMenuSub,
  DropdownMenuSubContent as ContextMenuSubContent,
  DropdownMenuSubTrigger as ContextMenuSubTrigger,
  Menu as ContextMenu
}

export type ContextMenuTriggerProps =
  & Omit<
    ComponentProps<typeof MenuContextTrigger>,
    "className"
  >
  & {
    readonly className?: string
  }

/** The area that opens the menu on right-click or long press. Focusable, so Shift+F10 opens it too. */
export function ContextMenuTrigger({ className, tabIndex = 0, ...props }: ContextMenuTriggerProps) {
  return (
    <MenuContextTrigger
      {...props}
      tabIndex={tabIndex}
      className={cn(
        "outline-none select-none [-webkit-touch-callout:none] focus-ring data-open:shadow-focus",
        className
      )}
    />
  )
}

/** Opens at the pointer, so no offset from a trigger. */
export function ContextMenuContent({
  sideOffset = 2,
  align = "start",
  ...props
}: DropdownMenuContentProps) {
  return <DropdownMenuContent {...props} sideOffset={sideOffset} align={align} />
}
