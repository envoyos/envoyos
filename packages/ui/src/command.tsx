import type { ComponentProps, ReactNode } from "react"

import {
  Command as CommandPrimitive,
  CommandEmpty as CommandEmptyPrimitive,
  CommandGroup as CommandGroupPrimitive,
  CommandGroupLabel as CommandGroupLabelPrimitive,
  CommandInput as CommandInputPrimitive,
  CommandItem as CommandItemPrimitive,
  CommandItemIcon,
  CommandList as CommandListPrimitive,
  CommandSeparator as CommandSeparatorPrimitive,
  CommandShortcut
} from "@ui-sdk/react/command"
import { DialogShortcut } from "@ui-sdk/react/dialog"
import { SearchIcon } from "./icons.tsx"

import { Dialog, DialogContent, type DialogProps, DialogTitle, DialogTrigger } from "./dialog.tsx"
import { cn } from "./lib/cn.ts"

export { createCommandController } from "@ui-sdk/react/command"

type Styled<T> = Omit<T, "className"> & { readonly className?: string }

export function Command({ className, ...props }: Styled<ComponentProps<typeof CommandPrimitive>>) {
  return (
    <CommandPrimitive
      {...props}
      className={cn("flex min-h-0 w-full flex-col overflow-hidden text-fg", className)}
    />
  )
}

export function CommandInput({
  className,
  ...props
}: Styled<ComponentProps<typeof CommandInputPrimitive>>) {
  return (
    <div className="flex h-14 shrink-0 items-center gap-3 px-4 shadow-[inset_0_-1px_0_var(--color-border)]">
      <SearchIcon aria-hidden="true" className="size-[18px] shrink-0 text-icon" />
      <CommandInputPrimitive
        {...props}
        className={cn(
          "h-full min-w-0 flex-1 bg-transparent text-[16px] tracking-[-0.01em] text-fg outline-none placeholder:text-fg-subtle [&::-webkit-search-cancel-button]:hidden",
          className
        )}
      />
    </div>
  )
}

export function CommandList({
  className,
  ...props
}: Styled<ComponentProps<typeof CommandListPrimitive>>) {
  return (
    <CommandListPrimitive
      {...props}
      className={cn(
        "max-h-[min(360px,50dvh)] min-h-0 scroll-py-2 overflow-y-auto overscroll-contain p-2 empty:hidden",
        className
      )}
    />
  )
}

export function CommandEmpty({
  className,
  ...props
}: Styled<ComponentProps<typeof CommandEmptyPrimitive>>) {
  return (
    <CommandEmptyPrimitive
      {...props}
      className={cn(
        "hidden flex-col items-center gap-1 px-6 py-10 text-center text-[15px] text-fg-muted data-empty:flex",
        className
      )}
    />
  )
}

export function CommandGroup({
  className,
  ...props
}: Styled<ComponentProps<typeof CommandGroupPrimitive>>) {
  return <CommandGroupPrimitive {...props} className={cn("[&+&]:mt-1", className)} />
}

export function CommandGroupLabel({
  className,
  ...props
}: Styled<ComponentProps<typeof CommandGroupLabelPrimitive>>) {
  return (
    <CommandGroupLabelPrimitive
      {...props}
      className={cn(
        "px-3 pt-2 pb-1.5 text-[12px] leading-4 font-medium text-fg-subtle",
        className
      )}
    />
  )
}

export function CommandSeparator({
  className,
  ...props
}: Styled<ComponentProps<typeof CommandSeparatorPrimitive>>) {
  return (
    <CommandSeparatorPrimitive
      {...props}
      className={cn("-mx-2 my-2 h-px bg-border", className)}
    />
  )
}

export type CommandItemProps =
  & Styled<
    Omit<ComponentProps<typeof CommandItemPrimitive>, "children">
  >
  & {
    readonly children?: ReactNode
    readonly icon?: ReactNode
  }

export function CommandItem({ className, icon, children, shortcut, ...props }: CommandItemProps) {
  return (
    <CommandItemPrimitive
      {...props}
      {...(shortcut === undefined ? {} : { shortcut })}
      className={cn(
        "group/item flex min-h-9 pointer-coarse:min-h-11 not-first:mt-0.5 cursor-default items-center gap-2.5 rounded-sm px-3 py-1.5 text-sm font-medium text-fg outline-none select-none transition-[background-color] duration-75",
        "data-highlighted:bg-hover active:bg-pressed data-disabled:opacity-40 data-pending:opacity-60",
        "[&_mark]:bg-transparent [&_mark]:text-accent [&_svg]:size-[18px] [&_svg]:shrink-0",
        className
      )}
    >
      {icon ?
        (
          <CommandItemIcon className="grid size-7 shrink-0 place-items-center rounded-sm bg-popover text-icon-strong shadow-hairline transition-colors duration-75 group-data-highlighted/item:text-fg">
            {icon}
          </CommandItemIcon>
        ) :
        null}
      {children}
      {shortcut ?
        (
          <CommandShortcut className="ms-auto shrink-0 ps-4 text-[13px] font-normal tracking-[0.02em] text-fg-subtle tabular" />
        ) :
        null}
    </CommandItemPrimitive>
  )
}

function Key({ children }: { readonly children: ReactNode }) {
  return (
    <kbd className="inline-grid h-5 min-w-5 place-items-center rounded-[5px] bg-popover px-1 font-sans text-[11px] font-medium text-fg-muted shadow-hairline">
      {children}
    </kbd>
  )
}

/** Keyboard hints along the bottom of a palette. */
export function CommandFooter({ className }: { readonly className?: string }) {
  return (
    <div
      className={cn(
        "flex h-11 shrink-0 items-center gap-4 bg-bg-2 px-4 text-[12px] text-fg-subtle shadow-[inset_0_1px_0_var(--color-border)] max-sm:hidden",
        className
      )}
    >
      <span className="flex items-center gap-1.5">
        <Key>↑</Key>
        <Key>↓</Key>
        Navigate
      </span>
      <span className="flex items-center gap-1.5">
        <Key>↵</Key>
        Open
      </span>
      <span className="ms-auto flex items-center gap-1.5">
        <Key>esc</Key>
        Close
      </span>
    </div>
  )
}

export type CommandDialogProps = DialogProps & {
  readonly label?: string
  readonly trigger?: ReactNode
  readonly shortcut?: string
  readonly children: ReactNode
}

/** A ⌘K palette: a trigger that shows its shortcut and a dialog that sits high on the page. */
export function CommandDialog({
  label = "Search",
  trigger = "Search…",
  shortcut = "mod+k",
  children,
  presentation = "dialog",
  ...props
}: CommandDialogProps) {
  return (
    <Dialog presentation={presentation} {...props}>
      <DialogTrigger
        shortcut={shortcut}
        variant="soft"
        className="w-72 max-w-full justify-start gap-2.5 ps-3 pe-2 font-normal text-fg-muted hover:text-fg"
      >
        <SearchIcon aria-hidden="true" />
        {/* The label gives way (with an ellipsis) so the shortcut always stays inside the trigger. */}
        <span className="min-w-0 flex-1 truncate text-start">{trigger}</span>
        <DialogShortcut className="shrink-0 rounded-[6px] bg-popover px-1.5 py-0.5 text-[12px] font-medium text-fg-muted shadow-hairline tabular" />
      </DialogTrigger>
      <DialogContent
        showClose={false}
        className="mt-[12vh] mb-auto w-[min(560px,calc(100%-2rem))] data-[presentation=sheet]:mt-0"
      >
        <DialogTitle className="sr-only">{label}</DialogTitle>
        {children}
      </DialogContent>
    </Dialog>
  )
}
