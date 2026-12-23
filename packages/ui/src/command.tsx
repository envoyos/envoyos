/**
 * A command palette: a searchable list of actions, plus a dialog that opens it from a shortcut.
 * @stability unstable
 * @since 0.0.1
 */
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
import {
  type ComponentProps,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useCallback,
  useState
} from "react"

import { Dialog, DialogContent, type DialogProps, DialogTitle, DialogTrigger } from "./dialog.tsx"
import { SearchIcon } from "./icons.tsx"
import { Kbd } from "./kbd.tsx"
import { useUiLabels } from "./labels.tsx"
import { type ClassNameProp, cn } from "./lib/cn.ts"

export { createCommandController } from "@ui-sdk/react/command"

type Modality = "keyboard" | "pointer"

/**
 * Tracks whether the keyboard or the pointer moves the highlight, so items ring the keyboard highlight only. Palettes
 * open from a shortcut, so the keyboard comes first.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Command({
  className,
  onKeyDownCapture,
  onPointerMoveCapture,
  ...props
}: ClassNameProp<ComponentProps<typeof CommandPrimitive>>) {
  const [modality, setModality] = useState<Modality>("keyboard")
  const keyDown = useCallback((event: KeyboardEvent<HTMLDivElement>) => {
    setModality("keyboard")
    onKeyDownCapture?.(event)
  }, [onKeyDownCapture])
  const pointerMove = useCallback((event: PointerEvent<HTMLDivElement>) => {
    setModality("pointer")
    onPointerMoveCapture?.(event)
  }, [onPointerMoveCapture])

  return (
    <CommandPrimitive
      {...props}
      data-modality={modality}
      onKeyDownCapture={keyDown}
      onPointerMoveCapture={pointerMove}
      className={cn("flex min-h-0 w-full flex-col overflow-hidden text-fg", className)}
    />
  )
}

/**
 * The search input at the top of the palette.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function CommandInput({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof CommandInputPrimitive>>) {
  return (
    <div className="flex h-[46px] shrink-0 items-center px-[18px] pt-1.5">
      <CommandInputPrimitive
        {...props}
        className={cn(
          "h-full min-w-0 flex-1 bg-transparent text-[13px] pointer-coarse:text-base tracking-[-0.01em] text-fg outline-none placeholder:text-fg-subtle [&::-webkit-search-cancel-button]:hidden",
          className
        )}
      />
    </div>
  )
}

/**
 * The scrolling list of groups and items.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function CommandList({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof CommandListPrimitive>>) {
  return (
    <CommandListPrimitive
      {...props}
      className={cn(
        "max-h-[min(404px,calc(80dvh-46px))] min-h-0 scroll-py-2 overflow-y-auto overscroll-contain px-1.5 pb-1.5 empty:hidden",
        className
      )}
    />
  )
}

/**
 * The message shown when no item matches the search.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function CommandEmpty({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof CommandEmptyPrimitive>>) {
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

/**
 * A group of related items. Consecutive groups are spaced apart.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function CommandGroup({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof CommandGroupPrimitive>>) {
  return <CommandGroupPrimitive {...props} className={cn("[&+&]:mt-1", className)} />
}

/**
 * The heading for a `CommandGroup`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function CommandGroupLabel({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof CommandGroupLabelPrimitive>>) {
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

/**
 * A hairline between groups.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function CommandSeparator({
  className,
  ...props
}: ClassNameProp<ComponentProps<typeof CommandSeparatorPrimitive>>) {
  return (
    <CommandSeparatorPrimitive
      {...props}
      className={cn("-mx-2 my-2 h-px bg-border", className)}
    />
  )
}

/**
 * Props for `CommandItem`. `icon` shows before the text, and `shortcut` is a key hint shown at the end.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type CommandItemProps =
  & ClassNameProp<
    Omit<ComponentProps<typeof CommandItemPrimitive>, "children">
  >
  & {
    readonly children?: ReactNode
    readonly icon?: ReactNode
  }

/**
 * One action in the palette. The `shortcut` is shown at the end of the row when set.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function CommandItem({ className, icon, children, shortcut, ...props }: CommandItemProps) {
  return (
    <CommandItemPrimitive
      {...props}
      {...(shortcut === undefined ? {} : { shortcut })}
      className={cn(
        "group/item flex min-h-9 pointer-coarse:min-h-11 my-0.5 cursor-default items-center gap-2 rounded-md px-3 py-1.5 text-[13px] font-normal text-fg outline-none select-none transition-[background-color] duration-150 data-highlighted:duration-0",
        "data-highlighted:bg-hover in-data-[modality=keyboard]:data-highlighted:shadow-[inset_0_0_0_2px_var(--color-focus)] active:bg-pressed data-disabled:opacity-40 data-pending:opacity-60",
        "[&_mark]:bg-transparent [&_mark]:text-accent [&_svg]:size-4 [&_svg]:shrink-0",
        className
      )}
    >
      {icon ?
        (
          <CommandItemIcon className="grid size-4 shrink-0 place-items-center text-icon transition-colors duration-75 group-data-highlighted/item:text-fg">
            {icon}
          </CommandItemIcon>
        ) :
        null}
      {children}
      {shortcut ?
        (
          <CommandShortcut className="ms-auto shrink-0 ps-4 text-[11px] font-normal tracking-[0.02em] text-fg-subtle tabular" />
        ) :
        null}
    </CommandItemPrimitive>
  )
}

/**
 * Keyboard hints along the bottom of a palette.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function CommandFooter({ className, ...props }: Omit<ComponentProps<"div">, "children">) {
  const labels = useUiLabels()

  return (
    <div
      {...props}
      className={cn(
        "flex h-11 shrink-0 items-center gap-4 bg-bg-2 px-4 text-[12px] text-fg-subtle shadow-[inset_0_1px_0_var(--color-border)] max-sm:hidden",
        className
      )}
    >
      <span className="flex items-center gap-1.5">
        <Kbd size="sm">↑</Kbd>
        <Kbd size="sm">↓</Kbd>
        {labels.navigate ?? "Navigate"}
      </span>
      <span className="flex items-center gap-1.5">
        <Kbd size="sm">↵</Kbd>
        {labels.open ?? "Open"}
      </span>
      <span className="ms-auto flex items-center gap-1.5">
        <Kbd size="sm">esc</Kbd>
        {labels.close ?? "Close"}
      </span>
    </div>
  )
}

/**
 * Props for `CommandDialog`, which extend `DialogProps`. `label` names the dialog for screen readers and defaults
 * to the search label. `trigger` replaces the trigger text. `shortcut` defaults to `mod+k`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export type CommandDialogProps = DialogProps & {
  readonly label?: string
  readonly trigger?: ReactNode
  readonly shortcut?: string
  readonly children: ReactNode
}

/**
 * A ⌘K palette: a trigger that shows its shortcut and a dialog that sits high on the page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function CommandDialog({
  label,
  trigger,
  shortcut = "mod+k",
  children,
  presentation = "dialog",
  ...props
}: CommandDialogProps) {
  const labels = useUiLabels()

  return (
    <Dialog presentation={presentation} {...props}>
      <DialogTrigger
        shortcut={shortcut}
        variant="soft"
        className="w-72 max-w-full justify-start gap-2.5 ps-3 pe-2 font-normal text-fg-muted hover:text-fg"
      >
        <SearchIcon aria-hidden="true" />
        {/* The label gives way (with an ellipsis) so the shortcut always stays inside the trigger. */}
        <span className="min-w-0 flex-1 truncate text-start">
          {trigger ?? (labels.search === undefined ? "Search…" : labels.search + "…")}
        </span>
        <DialogShortcut className="shrink-0 rounded-[6px] bg-popover px-1.5 py-0.5 text-[12px] font-medium text-fg-muted shadow-hairline tabular" />
      </DialogTrigger>
      <DialogContent
        showClose={false}
        dimBackground={presentation === "sheet"}
        className="popup-surface mt-[13dvh] mb-auto w-[min(720px,calc(100%-2rem))] bg-popover data-[presentation=sheet]:mt-0"
      >
        <DialogTitle className="sr-only">{label ?? labels.search ?? "Search"}</DialogTitle>
        {children}
      </DialogContent>
    </Dialog>
  )
}
